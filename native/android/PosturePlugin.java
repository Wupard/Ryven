package xyz.wupard.ryven;

import android.app.*;
import android.content.*;
import android.os.Build;
import android.provider.Settings;
import androidx.core.app.NotificationCompat;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Calendar;
import org.json.*;

@CapacitorPlugin(name = "RyvenPosture")
public class PosturePlugin extends Plugin {
    private static final String CHANNEL = "ryven-posture";
    private static final String FIRE = "xyz.wupard.ryven.POSTURE";
    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(CHANNEL, Context.MODE_PRIVATE);
    }

    @PluginMethod
    public void settings(PluginCall call) {
        Context c = getContext();
        Intent intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
            .putExtra(Settings.EXTRA_APP_PACKAGE, c.getPackageName());
        if (Build.VERSION.SDK_INT >= 26 && c.getSystemService(NotificationManager.class).areNotificationsEnabled()) {
            intent.setAction(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS)
                .putExtra(Settings.EXTRA_CHANNEL_ID, CHANNEL);
        }
        if (Build.VERSION.SDK_INT < 26) intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
            android.net.Uri.parse("package:" + c.getPackageName()));
        try {
            c.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            call.resolve();
        } catch (RuntimeException e) { call.reject("Settings unavailable", e); }
    }

    @PluginMethod
    public void sync(PluginCall call) {
        try {
            Context c = getContext();
            JSONArray plan = call.getArray("plan");
            if (plan == null) { call.reject("Missing plan"); return; }
            NotificationManager nm = c.getSystemService(NotificationManager.class);
            boolean enabled = nm.areNotificationsEnabled();
            if (Build.VERSION.SDK_INT >= 26 && plan.length() > 0) {
                nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Postür hatırlatmaları",
                    NotificationManager.IMPORTANCE_DEFAULT));
                enabled &= nm.getNotificationChannel(CHANNEL).getImportance() != NotificationManager.IMPORTANCE_NONE;
            }
            JSObject result = new JSObject();
            result.put("enabled", enabled);
            result.put("exact", install(c, plan, -1));
            call.resolve(result);
        } catch (Exception e) { call.reject("Posture schedule failed", e); }
    }

    private static PendingIntent operation(Context c, int id) {
        return PendingIntent.getBroadcast(c, id, new Intent(c, Receiver.class).setAction(FIRE)
            .putExtra("id", id), PendingIntent.FLAG_IMMUTABLE);
    }

    private static synchronized boolean install(Context c, JSONArray plan, int only) throws JSONException {
        AlarmManager alarms = c.getSystemService(AlarmManager.class);
        boolean exact = Build.VERSION.SDK_INT < 31 || alarms.canScheduleExactAlarms();
        SharedPreferences.Editor edit = prefs(c).edit();
        JSONObject slots = new JSONObject();
        for (int i = 0; i < plan.length(); i++) {
            JSONObject row = plan.getJSONObject(i);
            slots.put(String.valueOf(row.getInt("id")), row);
        }
        for (int id = 710; id < 724; id++) {
            if (only != -1 && id != only) continue;
            JSONObject row = slots.optJSONObject(String.valueOf(id));
            if (row == null) {
                alarms.cancel(operation(c, id));
                edit.remove("due" + id);
                continue;
            }
            JSONObject time = row.getJSONObject("schedule").getJSONObject("on");
            Calendar next = Calendar.getInstance();
            next.set(Calendar.HOUR_OF_DAY, time.getInt("hour"));
            next.set(Calendar.MINUTE, time.getInt("minute"));
            next.set(Calendar.SECOND, 0);
            next.set(Calendar.MILLISECOND, 0);
            next.add(Calendar.DATE, (time.getInt("weekday") - next.get(Calendar.DAY_OF_WEEK) + 7) % 7);
            if (next.getTimeInMillis() <= System.currentTimeMillis()) next.add(Calendar.DATE, 7);
            long due = next.getTimeInMillis();
            edit.putLong("due" + id, due);
            PendingIntent alarm = operation(c, id);
            if (exact) {
                try {
                    alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, due, alarm);
                } catch (SecurityException denied) { exact = false; }
            }
            if (!exact) alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, due, alarm);
        }
        edit.putString("plan", plan.toString()).apply();
        return exact;
    }

    public static class Receiver extends BroadcastReceiver {
        @Override public void onReceive(Context c, Intent intent) {
            synchronized (PosturePlugin.class) {
                try {
                    JSONArray plan = new JSONArray(prefs(c).getString("plan", "[]"));
                    if (FIRE.equals(intent.getAction())) {
                        int id = intent.getIntExtra("id", -1);
                        long due = prefs(c).getLong("due" + id, Long.MAX_VALUE);
                        if (due > System.currentTimeMillis()) return;
                        for (int i = 0; i < plan.length(); i++) {
                            JSONObject row = plan.getJSONObject(i);
                            if (row.getInt("id") != id) continue;
                            PendingIntent open = PendingIntent.getActivity(c, id,
                                new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
                                PendingIntent.FLAG_IMMUTABLE);
                            // Existing alarms use IDs 710–716 for morning and 717–723 for evening.
                            boolean evening = "evening".equals(row.optString("period", id >= 717 ? "evening" : "morning"));
                            int icon = evening ? R.drawable.ic_posture_evening : R.drawable.ic_posture_morning;
                            Notification notification = new NotificationCompat.Builder(c, CHANNEL)
                                .setSmallIcon(icon).setContentTitle("Ryven")
                                .setContentText(row.getString("body")).setContentIntent(open)
                                .setAutoCancel(true).build();
                            try { c.getSystemService(NotificationManager.class).notify(id, notification); }
                            catch (SecurityException denied) { /* Recheck on resume. */ }
                        }
                    }
                    install(c, plan, intent.getIntExtra("id", -1));
                } catch (JSONException invalid) { android.util.Log.e(CHANNEL, "Invalid schedule", invalid); }
            }
        }
    }
}
