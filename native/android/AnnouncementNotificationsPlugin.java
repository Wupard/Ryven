package xyz.wupard.ryven;

import android.content.Context;
import androidx.work.BackoffPolicy;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.concurrent.TimeUnit;

@CapacitorPlugin(name = "AnnouncementNotifications")
public final class AnnouncementNotificationsPlugin extends Plugin {
    private static final String WORK = "ryven-announcements";

    @PluginMethod
    public void getStatus(PluginCall call) {
        resolve(call, AnnouncementWorker.preferences(getContext()).getLong("enabledSince", 0) > 0);
    }

    @PluginMethod
    public void setEnabled(PluginCall call) {
        boolean enable = Boolean.TRUE.equals(call.getBoolean("enabled", false));
        Context context = getContext();
        synchronized (AnnouncementWorker.SETTINGS_LOCK) {
            var prefs = AnnouncementWorker.preferences(context);
            WorkManager work = WorkManager.getInstance(context);
            if (!enable) {
                prefs.edit().clear().apply();
                work.cancelUniqueWork(WORK);
                resolve(call, false);
                return;
            }
            if (!AnnouncementWorker.notificationsAllowed(context)) {
                resolve(call, false);
                return;
            }
            if (prefs.getLong("enabledSince", 0) == 0) {
                prefs.edit().putLong("enabledSince", System.currentTimeMillis()).apply();
            }
            work.enqueueUniquePeriodicWork(WORK, ExistingPeriodicWorkPolicy.KEEP,
                new PeriodicWorkRequest.Builder(AnnouncementWorker.class, 15, TimeUnit.MINUTES)
                    .setConstraints(new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                    .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 5, TimeUnit.MINUTES)
                    .build());
            resolve(call, true);
        }
    }

    private void resolve(PluginCall call, boolean enabled) {
        call.resolve(new JSObject().put("enabled", enabled));
    }
}
