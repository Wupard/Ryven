package xyz.wupard.ryven;

import android.app.Activity;
import android.app.NotificationManager;
import android.content.*;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.activity.result.ActivityResult;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.content.FileProvider;
import androidx.work.ExistingWorkPolicy;
import androidx.work.OneTimeWorkRequest;
import androidx.work.WorkManager;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.util.UUID;
import static xyz.wupard.ryven.UpdateWorker.LOCK;

@CapacitorPlugin(name="RyvenUpdate")
public class UpdatePlugin extends Plugin {
    static volatile boolean foreground;
    private SharedPreferences prefs;
    private ActivityResultLauncher<Intent> installer;
    private PackageInfo installed;

    private String state() { return prefs.getString("state","idle"); }
    private File apk() { return UpdateWorker.file(getContext(), prefs); }

    private void transition(String state, String error) {
        prefs.edit().putString("state",state).putString("error",error).commit();
    }

    @Override public void load() {
        installer = bridge.registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), this::result);
        prefs = getContext().getSharedPreferences("ryvenUpdate", 0);
        synchronized (LOCK) {
            try {
                installed = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
                int code = prefs.getInt("code",0);
                if (code > 0 && installed.versionCode >= code) {
                    apk().delete();
                    boolean success = UpdateTransfer.completed(state(), code, installed.versionCode,
                        prefs.getString("version",""), installed.versionName);
                    transition(success ? "completed" : "idle", null);
                } else if (UpdateTransfer.active(state())) {
                    if (prefs.contains("session")) enqueue();
                    else transition("failed","İndirme kesildi. Tekrar dene.");
                } else if ("installing".equals(state()) || "pending".equals(state())) {
                    transition("ready","Kurulum tamamlanmadı. Tekrar deneyebilirsin.");
                }
            } catch (Exception error) { transition("failed","Sürüm bilgisi okunamadı."); }
        }
    }

    private void enqueue() {
        String session = prefs.getString("session","");
        OneTimeWorkRequest request = new OneTimeWorkRequest.Builder(UpdateWorker.class)
            .setInputData(new androidx.work.Data.Builder().putString("session",session).build()).build();
        WorkManager.getInstance(getContext()).enqueueUniqueWork(session, ExistingWorkPolicy.KEEP, request);
    }

    @PluginMethod public void status(PluginCall call) {
        synchronized (LOCK) {
            File file = apk();
            if (("ready".equals(state()) || "permission".equals(state())) && !file.isFile())
                transition("failed","APK bulunamadı. Tekrar indir.");
            JSObject result = new JSObject();
            for (String key : new String[]{"version","previous","notes","date","error"})
                result.put(key,prefs.getString(key,""));
            result.put("state",state());
            result.put("installed",installed == null ? "" : installed.versionName);
            result.put("postponed",prefs.getBoolean("postponed",false));
            result.put("bytes",file.length());
            result.put("size",prefs.getInt("size",0));
            long age = android.os.SystemClock.elapsedRealtime() - prefs.getLong("sample",0);
            result.put("speed",age >= 0 && age < 2500 ? prefs.getLong("speed",0) : 0);
            call.resolve(result);
        }
    }

    @PluginMethod public void acknowledge(PluginCall call) {
        synchronized (LOCK) {
            if ("completed".equals(state())) transition("idle", null);
            else if ("ready".equals(state()) || "permission".equals(state()))
                prefs.edit().putBoolean("postponed",true).apply();
            call.resolve();
        }
    }

    @PluginMethod public void download(PluginCall call) {
        synchronized (LOCK) {
            String version = call.getString("version","");
            int size = call.getInt("size",0);
            if (!version.matches("[0-9]{1,3}\\.[0-9]{1,3}\\.[0-9]{1,3}") || size <= 0 || installed == null) {
                call.reject("Geçersiz sürüm."); return;
            }
            String[] parts = version.split("\\.");
            int code = Integer.parseInt(parts[0])*1000000 + Integer.parseInt(parts[1])*1000 + Integer.parseInt(parts[2]);
            if (code <= installed.versionCode || !java.util.Arrays.asList("idle","failed","cancelled").contains(state())) {
                call.reject("Sürüm uygun değil veya güncelleme devam ediyor."); return;
            }
            apk().delete();
            prefs.edit().clear().putString("version",version).putInt("code",code).putInt("size",size)
                .putString("previous",installed.versionName).putString("notes",call.getString("notes",""))
                .putString("date",call.getString("date","")).putString("session",UUID.randomUUID().toString())
                .putString("state","downloading").commit();
            enqueue();
            call.resolve();
        }
    }

    @PluginMethod public void cancel(PluginCall call) {
        synchronized (LOCK) {
            if (UpdateTransfer.active(state())) {
                transition("cancelled",null);
                WorkManager.getInstance(getContext()).cancelUniqueWork(prefs.getString("session",""));
                apk().delete();
            }
            call.resolve();
        }
    }

    @Override protected void handleOnPause() { foreground = false; }

    @Override protected void handleOnResume() {
        foreground = true;
        getContext().getSystemService(NotificationManager.class).cancel(UpdateWorker.READY);
        synchronized (LOCK) {
            if (UpdateTransfer.canResume(state(),allowed())) transition("ready",null);
            if ("pending".equals(state())) transition("ready","Kurulum henüz tamamlanmadı.");
        }
    }

    @PluginMethod public void install(PluginCall call) {
        synchronized (LOCK) {
            if (!foreground || (!"ready".equals(state()) && !"permission".equals(state()))) {
                call.reject("APK hazır değil."); return;
            }
            if (!allowed()) {
                transition("permission",null);
                try {
                    getActivity().startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getContext().getPackageName())));
                } catch (Exception e) { transition("ready","Yükleme izni ayarları açılamadı."); }
            } else {
                transition("installing",null);
                java.util.concurrent.CompletableFuture.runAsync(() -> {
                    try {
                        UpdateWorker.verify(getContext(),apk(),prefs.getInt("size",0),prefs.getString("version",""),
                            prefs.getInt("code",0),prefs.getString("hash",""));
                        getActivity().runOnUiThread(this::launch);
                    } catch (Exception error) {
                        synchronized (LOCK) {
                            if ("installing".equals(state())) transition("failed","APK doğrulanamadı. Tekrar indir.");
                        }
                    }
                });
            }
            call.resolve();
        }
    }

    private void launch() {
        synchronized (LOCK) {
            if (!"installing".equals(state())) return;
            if (!foreground || getActivity().isDestroyed() || !allowed()) {
                transition("ready",null); return;
            }
            try {
                File apk = apk();
                Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName()+".fileprovider", apk);
                Intent intent = new Intent(Intent.ACTION_INSTALL_PACKAGE, uri)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    .putExtra(Intent.EXTRA_RETURN_RESULT, true);
                transition("pending",null);
                installer.launch(intent);
            } catch (Exception error) { transition("ready","Android yükleyicisi açılamadı."); }
        }
    }

    private void result(ActivityResult result) {
        synchronized (LOCK) {
            if (!"pending".equals(state())) return;
            if (result.getResultCode() != Activity.RESULT_OK)
                transition("ready", result.getResultCode() == Activity.RESULT_CANCELED ?
                    "Kurulum iptal edildi." : "Kurulum tamamlanamadı. Tekrar dene.");
        }
    }

    private boolean allowed() {
        return Build.VERSION.SDK_INT < 26 || getContext().getPackageManager().canRequestPackageInstalls();
    }
}
