package xyz.wupard.ryven;

import android.content.Context;
import androidx.work.BackoffPolicy;
import androidx.work.Constraints;
import androidx.work.ExistingWorkPolicy;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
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
    // Keep the destination until an authenticated workspace is listening.
    private final Object routeLock = new Object();

    @Override protected void handleOnNewIntent(android.content.Intent intent) {
        if (intent == null || intent.getBooleanExtra("ryvenRouted",false) || (intent.getFlags() & android.content.Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        String id = intent.getStringExtra("ryvenNotice");
        // Capacitor Local Notifications 8 uses this spelling for reminder taps.
        if (id == null && !intent.hasExtra("LocalNotficationObject") && !intent.hasExtra("google.message_id")) return;
        synchronized (routeLock) {
            getContext().getSharedPreferences("notificationRoute", 0).edit()
                .putString("pending", id == null ? "local" : id).apply();
            intent.putExtra("ryvenRouted",true);
        }
        notifyListeners("inbox", new JSObject());
    }

    @PluginMethod public void takeRoute(PluginCall call) {
        synchronized (routeLock) {
            var routes = getContext().getSharedPreferences("notificationRoute", 0);
            var result = new JSObject();
            if (routes.contains("pending")) {
                result.put("id", routes.getString("pending", ""));
                routes.edit().remove("pending").apply();
            }
            call.resolve(result);
        }
    }

    private static final String WORK = "ryven-announcements";
    private static final String REFRESH = "ryven-announcements-refresh";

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
                work.cancelUniqueWork(REFRESH);
                AnnouncementMessagingService.syncSubscription(context, false);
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
            refreshAnnouncements(context);
            resolve(call, true);
        }
    }

    @PluginMethod
    public void refresh(PluginCall call) {
        refreshAnnouncements(getContext());
        call.resolve();
    }

    @PluginMethod
    public void getReceived(PluginCall call) {
        try {
            var notices = new org.json.JSONArray(AnnouncementWorker.preferences(getContext()).getString("inbox", "[]"));
            call.resolve(new JSObject().put("notices", notices));
        } catch (Exception error) { call.reject("Could not read announcements"); }
    }

    @PluginMethod
    public void sendTest(PluginCall call) {
        try {
            call.resolve(new JSObject().put("shown", AnnouncementWorker.postTestNotification(getContext())));
        } catch (SecurityException error) {
            call.resolve(new JSObject().put("shown", false));
        }
    }

    private void refreshAnnouncements(Context context) {
        boolean enabled = AnnouncementWorker.preferences(context).getLong("enabledSince", 0) != 0;
        AnnouncementMessagingService.syncSubscription(context, enabled);
        if (!enabled || !AnnouncementWorker.notificationsAllowed(context)) return;
        WorkManager.getInstance(context).enqueueUniqueWork(REFRESH, ExistingWorkPolicy.KEEP,
            new OneTimeWorkRequest.Builder(AnnouncementWorker.class)
                .setConstraints(new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .build());
    }

    private void resolve(PluginCall call, boolean enabled) {
        call.resolve(new JSObject().put("enabled", enabled));
    }
}
