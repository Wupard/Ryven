package xyz.wupard.ryven;

import android.app.Activity;
import android.content.*;
import android.content.pm.*;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.activity.result.ActivityResult;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.content.FileProvider;
import com.getcapacitor.*;
import com.getcapacitor.annotation.*;
import java.io.*;
import java.net.*;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.concurrent.*;

@CapacitorPlugin(name="RyvenUpdate")
public class UpdatePlugin extends Plugin {
    // One writer per process, including across Activity recreation.
    private static final ExecutorService worker = Executors.newSingleThreadExecutor();
    private static final Object lock = new Object();
    private static String state, version, error;
    private static java.lang.ref.WeakReference<UpdatePlugin> current;
    private static int code, size;
    private static volatile int bytes;
    private static volatile boolean cancelled;
    private static volatile HttpURLConnection connection;
    private static long started;
    private File apk;
    private ActivityResultLauncher<Intent> installer;
    private SharedPreferences prefs;

    private void transition(String next) {
        synchronized (lock) {
            state = next;
            prefs.edit().putString("state", state).putString("version", version)
                .putInt("code", code).putInt("size", size).apply();
        }
    }

    @Override public void load() {
        installer = bridge.registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), this::result);
        apk = new File(getContext().getCacheDir(), "Ryven.apk");
        prefs = getContext().getSharedPreferences("ryvenUpdate", 0);
        synchronized (lock) {
            current = new java.lang.ref.WeakReference<>(this);
            if (state != null) return;
            version = prefs.getString("version", "");
            code = prefs.getInt("code", 0);
            size = prefs.getInt("size", 0);
            state = prefs.getString("state", "idle");
            try {
                if (code > 0 && installed().versionCode >= code && !state.equals("idle")) {
                    apk.delete();
                    transition(state.equals("installing") && installed().versionCode == code ? "completed" : "idle");
                } else if (state.equals("installing") || state.equals("ready") || state.equals("permission")) {
                    if (!apk.exists()) transition("failed");
                    else if (!state.equals("permission")) transition("ready");
                } else {
                    apk.delete();
                    if (state.equals("downloading") || state.equals("verifying")) transition("failed");
                }
            } catch (Exception e) { transition("failed"); }
        }
    }

    @PluginMethod public void status(PluginCall call) {
        synchronized (lock) {
            JSObject result = new JSObject();
            result.put("state", state);
            result.put("version", version);
            result.put("bytes", bytes);
            result.put("size", size);
            result.put("speed", bytes * 1000L / Math.max(1, android.os.SystemClock.elapsedRealtime() - started));
            result.put("error", error);
            call.resolve(result);
            if (state.equals("completed")) transition("idle");
        }
    }

    @PluginMethod public void download(PluginCall call) {
        synchronized (lock) {
            if (!Arrays.asList("idle","failed","cancelled","completed","ready","permission").contains(state)) {
                call.reject("Güncelleme devam ediyor."); return;
            }
            String tag = call.getString("version", "");
            int length = call.getInt("size", 0);
            if (!tag.matches("[0-9]{1,3}\\.[0-9]{1,3}\\.[0-9]{1,3}") || length <= 0) {
                call.reject("Geçersiz sürüm."); return;
            }
            String[] parts = tag.split("\\.");
            version = tag;
            code = Integer.parseInt(parts[0])*1000000 + Integer.parseInt(parts[1])*1000 + Integer.parseInt(parts[2]);
            size = length;
            bytes = 0;
            error = null;
            cancelled = false;
            started = android.os.SystemClock.elapsedRealtime();
            transition("downloading");
            worker.execute(() -> prepare(true));
            call.resolve();
        }
    }

    private InputStream open(String suffix) throws IOException {
        URL url = new URL("https://github.com/Wupard/Ryven/releases/download/android-v" + version + "/Ryven.apk" + suffix);
        connection = (HttpURLConnection) url.openConnection();
        connection.setConnectTimeout(12000);
        connection.setReadTimeout(20000);
        connection.setRequestProperty("Accept-Encoding", "identity");
        if (connection.getResponseCode() != 200) throw new IOException();
        return connection.getInputStream();
    }

    private void prepare(boolean download) {
        try {
            byte[] buffer = new byte[65536];
            if (download) {
                apk.delete();
                if (apk.getParentFile().getUsableSpace() < size * 2L) throw new IOException("storage");
                try (InputStream in = open(""); FileOutputStream out = new FileOutputStream(apk)) {
                    UpdateTransfer.copy(in, out, size, () -> cancelled, n -> bytes = n);
                }
                connection.disconnect();
            }
            if (cancelled || apk.length() != size) throw new IOException();
            transition("verifying");
            String checksum = prefs.getString("hash", "");
            if (download) {
                try (InputStream in = open(".sha256")) {
                    int n = 0, b;
                    while ((b = in.read()) != -1 && n < 256) buffer[n++] = (byte)b;
                    checksum = new String(buffer, 0, n, "US-ASCII").trim();
                    if (!checksum.matches("[a-fA-F0-9]{64}\\s+\\*?Ryven\\.apk")) throw new IOException();
                    checksum = checksum.substring(0,64);
                }
            }
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            try (InputStream in = new FileInputStream(apk)) {
                int n;
                while (!cancelled && (n = in.read(buffer)) != -1) digest.update(buffer,0,n);
            }
            StringBuilder hash = new StringBuilder();
            for (byte b : digest.digest()) hash.append(String.format("%02x", b));
            if (!hash.toString().equalsIgnoreCase(checksum)) throw new SecurityException();
            verifyPackage();
            synchronized (lock) {
                if (cancelled) throw new IOException();
                prefs.edit().putString("hash", checksum).apply();
                if (download) transition("ready");
                else new android.os.Handler(android.os.Looper.getMainLooper()).post(() -> {
                    synchronized (lock) {
                        UpdatePlugin plugin = current.get();
                        if (plugin == null || plugin.getActivity().isDestroyed()) transition("ready");
                        else plugin.launch();
                    }
                });
            }
        } catch (Exception e) {
            synchronized (lock) {
                apk.delete();
                error = "storage".equals(e.getMessage()) || String.valueOf(e.getMessage()).contains("ENOSPC")
                    ? "Yeterli depolama alanı yok." : state.equals("verifying")
                    ? "APK doğrulanamadı." : "İndirme kesildi. Bağlantını kontrol et.";
                transition(cancelled ? "cancelled" : "failed");
            }
        } finally {
            if (connection != null) connection.disconnect();
            connection = null;
        }
    }

    private int flags() {
        return Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
    }

    private PackageInfo installed() throws Exception {
        return getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), flags());
    }

    private Signature[] signers(PackageInfo info) {
        return Build.VERSION.SDK_INT >= 28 ? info.signingInfo.getApkContentsSigners() : info.signatures;
    }

    private void verifyPackage() throws Exception {
        PackageInfo current = installed();
        PackageInfo next = getContext().getPackageManager().getPackageArchiveInfo(apk.getPath(), flags());
        if (next == null || !current.packageName.equals(next.packageName) ||
            next.versionCode != code || code <= current.versionCode || !version.equals(next.versionName) ||
            (Build.VERSION.SDK_INT >= 28 && next.getLongVersionCode() != code) ||
            next.applicationInfo.minSdkVersion > Build.VERSION.SDK_INT ||
            signers(current).length == 0 || !Arrays.equals(signers(current), signers(next))) throw new SecurityException();
    }

    @PluginMethod public void cancel(PluginCall call) {
        synchronized (lock) {
            if (state.equals("downloading") || state.equals("verifying")) {
                cancelled = true;
                HttpURLConnection active = connection;
                if (active != null) CompletableFuture.runAsync(active::disconnect);
            } else if (state.equals("permission") || state.equals("ready")) {
                apk.delete();
                transition("cancelled");
            }
            call.resolve();
        }
    }

    private boolean allowed() {
        return Build.VERSION.SDK_INT < 26 || getContext().getPackageManager().canRequestPackageInstalls();
    }

    @PluginMethod public void install(PluginCall call) {
        synchronized (lock) {
            if (!state.equals("ready") && !state.equals("permission")) { call.reject("APK hazır değil."); return; }
            if (!allowed()) {
                transition("permission");
                try {
                    getActivity().startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getContext().getPackageName())));
                } catch (Exception e) { transition("failed"); }
            } else resumeInstall();
            call.resolve();
        }
    }

    @Override protected void handleOnResume() {
        synchronized (lock) {
            if (UpdateTransfer.canResume(state, allowed())) resumeInstall();
        }
    }

    private void resumeInstall() {
        cancelled = false;
        transition("verifying");
        worker.execute(() -> prepare(false));
    }

    private void launch() {
        synchronized (lock) {
            if (cancelled) { apk.delete(); transition("cancelled"); return; }
            if (!allowed()) { transition("permission"); return; }
            try {
                Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName()+".fileprovider", apk);
                Intent intent = new Intent(Intent.ACTION_INSTALL_PACKAGE, uri)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    .putExtra(Intent.EXTRA_RETURN_RESULT, true);
                transition("installing");
                installer.launch(intent);
            } catch (Exception e) { transition("failed"); }
        }
    }

    private void result(ActivityResult result) {
        synchronized (lock) {
            if (!"installing".equals(state)) return;
            if (result.getResultCode() == Activity.RESULT_OK) { apk.delete(); transition("completed"); }
            else transition(result.getResultCode() == Activity.RESULT_CANCELED ? "ready" : "failed");
        }
    }
}
