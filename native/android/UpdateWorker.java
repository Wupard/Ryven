package xyz.wupard.ryven;

import android.app.*;
import android.content.*;
import android.content.pm.*;
import android.os.Build;
import android.os.SystemClock;
import androidx.core.app.NotificationCompat;
import androidx.work.ForegroundInfo;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.io.*;
import java.net.*;
import java.security.MessageDigest;
import java.util.Arrays;

public final class UpdateWorker extends Worker {
    static final Object LOCK = new Object();
    private static final Object WRITER = new Object();
    static final int READY = 74362;
    private static final String CHANNEL = "ryven-updates";
    private final SharedPreferences prefs;
    private final String session;
    private volatile HttpURLConnection connection;
    private long lastSample;
    private int lastBytes;

    public UpdateWorker(Context context, WorkerParameters params) {
        super(context, params);
        prefs = context.getSharedPreferences("ryvenUpdate", 0);
        session = getInputData().getString("session");
    }

    static File file(Context context, SharedPreferences prefs) {
        String id = prefs.getString("session", "");
        if (id.isEmpty()) return new File(context.getCacheDir(), "Ryven.apk");
        File root = new File(context.getFilesDir(), "updates");
        root.mkdirs();
        return new File(root, id + ".apk");
    }

    private boolean stopped() {
        return isStopped() || !session.equals(prefs.getString("session", "")) ||
            "cancelled".equals(prefs.getString("state", ""));
    }

    @Override public void onStopped() {
        HttpURLConnection active = connection;
        if (active != null) java.util.concurrent.CompletableFuture.runAsync(active::disconnect);
    }

    private Notification notification(String title, int bytes, int size) {
        Context context = getApplicationContext();
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26) manager.createNotificationChannel(
            new NotificationChannel(CHANNEL, "Ryven güncellemeleri", NotificationManager.IMPORTANCE_LOW));
        return new NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(size > 0 ? android.R.drawable.stat_sys_download : android.R.drawable.stat_sys_download_done)
            .setContentTitle(title).setContentText("Ryven " + prefs.getString("version", "") +
                (size > 0 ? " · %" + (bytes * 100L / size) : ""))
            .setOnlyAlertOnce(true).setOngoing(size > 0).setAutoCancel(size == 0)
            .setContentIntent(AnnouncementWorker.inboxIntent(context, "update-session"))
            .setProgress(size, bytes, false).build();
    }

    private void progress(int bytes, int size) {
        long now = SystemClock.elapsedRealtime();
        if (lastSample != 0 && now - lastSample < 750 && bytes != size) return;
        synchronized (LOCK) {
            if (stopped()) return;
            long speed = lastSample == 0 || bytes <= lastBytes ? 0 : (bytes - lastBytes) * 1000L / Math.max(1, now - lastSample);
            prefs.edit().putLong("speed",speed).putLong("sample",now).apply();
            lastBytes = bytes;
            lastSample = now;
            Notification notice = notification(bytes == size ? "APK doğrulanıyor" : "Yeni sürüm indiriliyor", bytes, size);
            setForegroundAsync(new ForegroundInfo(READY - 1, notice,
                Build.VERSION.SDK_INT >= 29 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC : 0));
        }
    }

    private HttpURLConnection open(String version, String suffix, int offset) throws IOException {
        URL url = new URL("https://github.com/Wupard/Ryven/releases/download/android-v" + version + "/Ryven.apk" + suffix);
        HttpURLConnection http = (HttpURLConnection) url.openConnection();
        connection = http;
        http.setConnectTimeout(12000);
        http.setReadTimeout(20000);
        http.setRequestProperty("Accept-Encoding", "identity");
        if (offset > 0) http.setRequestProperty("Range", "bytes=" + offset + "-");
        int response = http.getResponseCode();
        if (response != 200 && !(response == 206 && offset > 0 &&
            String.valueOf(http.getHeaderField("Content-Range")).startsWith("bytes " + offset + "-"))) throw new IOException();
        return http;
    }

    @Override public Result doWork() {
        synchronized (WRITER) {
            final File apk;
            final int size, code;
            final String version;
            synchronized (LOCK) {
                if (stopped() || !UpdateTransfer.active(prefs.getString("state",""))) return Result.success();
                apk = file(getApplicationContext(), prefs);
                size = prefs.getInt("size", 0);
                code = prefs.getInt("code",0);
                version = prefs.getString("version", "");
            }
            try {
                int offset = (int)apk.length();
                if (apk.getParentFile().getUsableSpace() < 2L * size - offset) throw new IOException("storage");
                progress(offset, size);
                if (offset < size) {
                    HttpURLConnection http = open(version, "", offset);
                    int start = http.getResponseCode() == 206 ? offset : 0;
                    synchronized (LOCK) {
                        if (stopped()) return Result.success();
                        prefs.edit().putString("state","downloading").remove("error").apply();
                    }
                    try (InputStream in = http.getInputStream(); FileOutputStream out = new FileOutputStream(apk, start > 0)) {
                        UpdateTransfer.copy(in, out, size - start, this::stopped, n -> progress(start + n, size));
                    }
                    http.disconnect();
                }
                synchronized (LOCK) {
                    if (stopped()) return Result.success();
                    prefs.edit().putString("state","downloaded").remove("error").apply();
                }
                String checksum;
                try (InputStream in = open(version, ".sha256", 0).getInputStream()) {
                    byte[] buffer = new byte[256];
                    int n = 0, b;
                    while (n < buffer.length && (b = in.read()) != -1) buffer[n++] = (byte)b;
                    checksum = new String(buffer, 0, n, "US-ASCII").trim();
                    if (!checksum.matches("[a-fA-F0-9]{64}\\s+\\*?Ryven\\.apk")) throw new SecurityException();
                    checksum = checksum.substring(0,64);
                }
                synchronized (LOCK) {
                    if (stopped()) return Result.success();
                    prefs.edit().putString("state","verifying").apply();
                }
                verify(getApplicationContext(), apk, size, version, code, checksum);
                synchronized (LOCK) {
                    if (stopped()) return Result.success();
                    prefs.edit().putString("hash",checksum).putString("state","ready").remove("error").commit();
                    if (!UpdatePlugin.foreground) {
                        try {
                            getApplicationContext().getSystemService(NotificationManager.class)
                                .notify(READY, notification("Güncelleme kuruluma hazır", 0, 0));
                        } catch (SecurityException denied) { /* In-app delivery remains available. */ }
                    }
                }
                return Result.success();
            } catch (Exception failure) {
                synchronized (LOCK) {
                    if (stopped()) return Result.success();
                    boolean storage = "storage".equals(failure.getMessage()) || String.valueOf(failure).contains("ENOSPC");
                    if (!storage && failure instanceof IOException && getRunAttemptCount() < 3) {
                        prefs.edit().putString("error","Bağlantı kesildi. Yeniden deneniyor…").putLong("speed",0).apply();
                        return Result.retry();
                    }
                    apk.delete();
                    prefs.edit().putString("state","failed").putString("error",storage ? "Yeterli depolama alanı yok."
                        : failure instanceof IOException ? "İndirme kesildi. Bağlantını kontrol et."
                        : "APK doğrulanamadı. Dosyayı yeniden indir.").commit();
                    return Result.failure();
                }
            } finally {
                if (connection != null) connection.disconnect();
                synchronized (LOCK) {
                    if (!session.equals(prefs.getString("session","")) || "cancelled".equals(prefs.getString("state","")))
                        apk.delete();
                }
            }
        }
    }

    static void verify(Context context, File apk, int size, String version, int code, String checksum) throws Exception {
        if (apk.length() != size) throw new SecurityException();
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        byte[] buffer = new byte[65536];
        try (InputStream in = new FileInputStream(apk)) {
            int n;
            while ((n = in.read(buffer)) != -1) digest.update(buffer,0,n);
        }
        StringBuilder hash = new StringBuilder();
        for (byte b : digest.digest()) hash.append(String.format("%02x", b));
        if (!hash.toString().equalsIgnoreCase(checksum)) throw new SecurityException();
        PackageInfo current = context.getPackageManager().getPackageInfo(context.getPackageName(), flags());
        PackageInfo next = context.getPackageManager().getPackageArchiveInfo(apk.getPath(), flags());
        if (next == null || !current.packageName.equals(next.packageName) ||
            next.versionCode != code || code <= current.versionCode || !version.equals(next.versionName) ||
            (Build.VERSION.SDK_INT >= 28 && next.getLongVersionCode() != code) ||
            next.applicationInfo.minSdkVersion > Build.VERSION.SDK_INT ||
            signers(current).length == 0 || !Arrays.equals(signers(current), signers(next))) throw new SecurityException();
    }

    private static int flags() {
        return Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
    }

    private static Signature[] signers(PackageInfo info) {
        return Build.VERSION.SDK_INT >= 28 ? info.signingInfo.getApkContentsSigners() : info.signatures;
    }

}
