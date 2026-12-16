package xyz.wupard.ryven;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.*;
import java.net.*;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name = "RyvenUpdater")
public class UpdatePlugin extends Plugin {
    private final AtomicBoolean busy = new AtomicBoolean();
    private final AtomicBoolean cancelled = new AtomicBoolean();
    private boolean permitted() {
        return Build.VERSION.SDK_INT < 26 || getContext().getPackageManager().canRequestPackageInstalls();
    }
    @PluginMethod public void permission(PluginCall call) {
        JSObject result = new JSObject();
        result.put("allowed", permitted());
        call.resolve(result);
    }
    @PluginMethod public void openSettings(PluginCall call) {
        try {
            if (!permitted()) getActivity().startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + getContext().getPackageName())));
            call.resolve();
        } catch (Exception e) { call.reject("İzin ayarları açılamadı."); }
    }
    @PluginMethod public void cancel(PluginCall call) {
        cancelled.set(true);
        call.resolve();
    }
    private static boolean trusted(URL url) {
        String host = url.getHost();
        return "https".equals(url.getProtocol()) && url.getUserInfo() == null &&
            (url.getPort() == -1 || url.getPort() == 443) &&
            ("github.com".equals(host) || "release-assets.githubusercontent.com".equals(host) ||
             "objects.githubusercontent.com".equals(host));
    }
    private HttpURLConnection connect(URL url) throws Exception {
        for (int i = 0; i < 8; i++) {
            if (!trusted(url)) throw new IOException("Güvenilmeyen indirme adresi.");
            HttpURLConnection c = (HttpURLConnection) url.openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(15000);
            c.setReadTimeout(20000);
            int status = c.getResponseCode();
            if (status == 200) return c;
            String next = c.getHeaderField("Location");
            c.disconnect();
            if (status < 300 || status >= 400 || next == null) throw new IOException("İndirme sunucusu yanıt vermedi.");
            url = new URL(url, next);
        }
        throw new IOException("Çok fazla yönlendirme.");
    }
    private long version(PackageInfo info) {
        return Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
    }
    private Signature[] signers(PackageInfo info) {
        return Build.VERSION.SDK_INT >= 28 && info.signingInfo != null ?
            info.signingInfo.getApkContentsSigners() : info.signatures;
    }
    private void verify(File apk, long expected) throws Exception {
        PackageManager pm = getContext().getPackageManager();
        int flags = Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
        PackageInfo installed = pm.getPackageInfo(getContext().getPackageName(), flags);
        PackageInfo incoming = pm.getPackageArchiveInfo(apk.getAbsolutePath(), flags);
        if (incoming == null || !installed.packageName.equals(incoming.packageName) ||
            version(incoming) != expected || version(incoming) <= version(installed) ||
            signers(installed) == null || signers(incoming) == null ||
            !Arrays.equals(signers(installed), signers(incoming)))
            throw new IOException("APK paket adı, sürümü veya imzası doğrulanamadı.");
    }
    @PluginMethod public void downloadAndInstall(PluginCall call) {
        String v = call.getString("version", "");
        Integer size = call.getInt("size", 0);
        String digest = call.getString("sha256", "");
        if (!v.matches("(0|[1-9][0-9]{0,2})\\.(0|[1-9][0-9]{0,2})\\.(0|[1-9][0-9]{0,2})") ||
            size <= 0 || size > 250_000_000 || (!digest.isEmpty() && !digest.matches("[a-f0-9]{64}"))) {
            call.reject("Geçersiz sürüm bilgisi."); return;
        }
        if (!permitted()) { call.reject("Yükleme izni gerekli."); return; }
        if (!busy.compareAndSet(false, true)) { call.reject("İndirme zaten sürüyor."); return; }
        cancelled.set(false);
        new Thread(() -> {
            File dir = new File(getContext().getCacheDir(), "ryven-updates");
            File apk = new File(dir, "Ryven.apk");
            HttpURLConnection connection = null;
            try {
                String[] parts = v.split("\\.");
                long expected = Long.parseLong(parts[0])*1000000 + Long.parseLong(parts[1])*1000 + Long.parseLong(parts[2]);
                if (!dir.exists() && !dir.mkdirs()) throw new IOException("İndirme klasörü açılamadı.");
                if (apk.exists() && !apk.delete()) throw new IOException("Eski APK temizlenemedi.");
                connection = connect(new URL("https://github.com/Wupard/Ryven/releases/download/android-v" + v + "/Ryven.apk"));
                MessageDigest hash = MessageDigest.getInstance("SHA-256");
                long total = 0, last = 0;
                try (InputStream in = connection.getInputStream(); FileOutputStream out = new FileOutputStream(apk)) {
                    byte[] buffer = new byte[32768];
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        if (cancelled.get()) throw new IOException("İndirme iptal edildi.");
                        total += read;
                        if (total > size) throw new IOException("APK boyutu uyuşmuyor.");
                        out.write(buffer, 0, read);
                        hash.update(buffer, 0, read);
                        if (System.currentTimeMillis() - last >= 150 || total == size) {
                            JSObject progress = new JSObject();
                            progress.put("received", total); progress.put("total", size);
                            notifyListeners("progress", progress);
                            last = System.currentTimeMillis();
                        }
                    }
                }
                if (total != size || cancelled.get()) throw new IOException("İndirme tamamlanmadı.");
                StringBuilder hex = new StringBuilder();
                for (byte b : hash.digest()) hex.append(String.format(java.util.Locale.ROOT, "%02x", b & 255));
                if (!digest.isEmpty() && !digest.equals(hex.toString())) throw new IOException("APK bütünlüğü doğrulanamadı.");
                verify(apk, expected);
                getActivity().runOnUiThread(() -> {
                    try {
                        if (cancelled.get() || !permitted()) throw new IOException("Kurulum iptal edildi veya izin eksik.");
                        Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName()+".updates", apk);
                        Intent intent = new Intent(Intent.ACTION_VIEW);
                        intent.setDataAndType(uri, "application/vnd.android.package-archive");
                        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        getActivity().startActivity(intent);
                        call.resolve();
                    } catch (Exception e) { apk.delete(); call.reject("Android kurulum ekranı açılamadı."); }
                    finally { busy.set(false); }
                });
            } catch (Exception e) {
                apk.delete(); busy.set(false); call.reject(e.getMessage() == null ? "Güncelleme başarısız." : e.getMessage());
            } finally { if (connection != null) connection.disconnect(); }
        }, "ryven-update").start();
    }
}
