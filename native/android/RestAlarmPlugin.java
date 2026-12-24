package xyz.wupard.ryven;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "RyvenRestAlarm")
public class RestAlarmPlugin extends Plugin {
    private static final String CHANNEL = "ryven-set-rest";
    private static final int ID = 42;

    private static SharedPreferences state(Context context) {
        return context.getSharedPreferences("workout-rest", Context.MODE_PRIVATE);
    }

    private static PendingIntent openApp(Context context) {
        Intent intent = new Intent(context, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(context, ID, intent, PendingIntent.FLAG_IMMUTABLE);
    }

    private static Uri sound(Context context) {
        return Uri.parse("android.resource://" + context.getPackageName() + "/raw/ryven_rest");
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        Context context = getContext();
        Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
            Uri.parse("package:" + context.getPackageName()));
        if (Build.VERSION.SDK_INT >= 26) {
            boolean channel = context.getSystemService(NotificationManager.class).areNotificationsEnabled();
            intent = new Intent(channel ? Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS
                : Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                .putExtra(Settings.EXTRA_APP_PACKAGE, context.getPackageName())
                .putExtra(Settings.EXTRA_CHANNEL_ID, CHANNEL);
        }
        try {
            context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            call.resolve();
        } catch (RuntimeException error) {
            call.reject("Cannot open notification settings", error);
        }
    }

    @PluginMethod
    public void update(PluginCall call) {
        try {
            long deadline = call.getLong("deadline", 0L);
            boolean exact = replace(getContext(), deadline);
            JSObject result = new JSObject();
            result.put("exact", exact);
            call.resolve(result);
        } catch (RuntimeException error) {
            call.reject("Could not set workout alarm", error);
        }
    }

    static synchronized void clearWorkoutRest(Context context, long expected) {
        if (expected <= 0 || state(context).getLong("deadline", 0) != expected) return;
        replace(context, 0);
        context.getSystemService(NotificationManager.class).cancel(ID);
    }

    private static synchronized boolean replace(Context context, long deadline) {
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        Intent intent = new Intent(context, Receiver.class).putExtra("deadline", deadline);
        PendingIntent previous = PendingIntent.getBroadcast(context, ID, intent,
            PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
        if (previous != null) {
            alarms.cancel(previous);
            previous.cancel();
        }
        state(context).edit().remove("deadline").apply();
        if (deadline <= System.currentTimeMillis()) return false;

        NotificationManager notifications = context.getSystemService(NotificationManager.class);
        notifications.cancel(ID);
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = new NotificationChannel(CHANNEL,
                "Ryven · Set arası dinlenme", NotificationManager.IMPORTANCE_HIGH);
            channel.enableVibration(true);
            channel.setSound(sound(context), new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            notifications.createNotificationChannel(channel);
        }

        PendingIntent alarm = PendingIntent.getBroadcast(context, ID, intent, PendingIntent.FLAG_IMMUTABLE);
        // A user-started timer can expire several times within Android's idle alarm quota.
        boolean exact = Build.VERSION.SDK_INT < 31 || alarms.canScheduleExactAlarms();
        if (exact) {
            try {
                alarms.setAlarmClock(new AlarmManager.AlarmClockInfo(deadline, openApp(context)), alarm);
            } catch (SecurityException revoked) {
                exact = false;
            }
        }
        if (!exact) alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, deadline, alarm);
        state(context).edit().putLong("deadline", deadline).apply();
        return exact;
    }

    // When exact alarms are disabled the foreground timer can beat the inexact broadcast.
    @PluginMethod
    public void finish(PluginCall call) {
        JSObject result = new JSObject();
        result.put("handled", deliver(getContext(), call.getLong("deadline", 0L)));
        call.resolve(result);
    }

    public static class Receiver extends BroadcastReceiver {
        @Override public void onReceive(Context context, Intent intent) {
            deliver(context, intent.getLongExtra("deadline", 0L));
        }
    }

    private static synchronized boolean deliver(Context context, long deadline) {
        SharedPreferences prefs = state(context);
        if (deadline <= 0 || deadline != prefs.getLong("deadline", 0)) return true;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (!manager.areNotificationsEnabled()) return false;
        Notification.Builder builder;
        if (Build.VERSION.SDK_INT >= 26) {
            builder = new Notification.Builder(context, CHANNEL);
        } else {
            builder = new Notification.Builder(context).setSound(sound(context))
                .setPriority(Notification.PRIORITY_HIGH).setDefaults(Notification.DEFAULT_VIBRATE);
        }
        try {
            manager.notify(ID, builder.setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setContentTitle("Ryven · Dinlenme bitti")
                .setContentText("Sıradaki sete hazırsın.")
                .setCategory(Notification.CATEGORY_ALARM)
                .setContentIntent(openApp(context)).setAutoCancel(true).build());
            prefs.edit().remove("deadline").apply();
            return true;
        } catch (SecurityException denied) {
            return false;
        }
    }
}
