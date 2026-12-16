package xyz.wupard.ryven;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import android.os.Build;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.pm.PackageInfoCompat;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashSet;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

public final class AnnouncementWorker extends Worker {
    static final Object SETTINGS_LOCK = new Object();
    private static final String CHANNEL = "ryven-announcements";
    private static final String FEED = "https://www.wupard.xyz/Ryven/api/notifications";
    private static final Pattern NOTICE_URL = Pattern.compile(
        "https://github\\.com/Wupard/Ryven/(issues/[0-9]+|releases/tag/android-v[0-9]+\\.[0-9]+\\.[0-9]+)");

    public AnnouncementWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    static SharedPreferences preferences(Context context) {
        return context.getSharedPreferences("ryven-announcements", Context.MODE_PRIVATE);
    }

    static boolean notificationsAllowed(Context context) {
        if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) return false;
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return true;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        manager.createNotificationChannel(new NotificationChannel(CHANNEL, "Ryven Duyurular", NotificationManager.IMPORTANCE_DEFAULT));
        return manager.getNotificationChannel(CHANNEL).getImportance() != NotificationManager.IMPORTANCE_NONE;
    }

    @NonNull
    @Override
    public Result doWork() {
        Context context = getApplicationContext();
        SharedPreferences prefs = preferences(context);
        long enabledSince = prefs.getLong("enabledSince", 0);
        if (enabledSince == 0 || !notificationsAllowed(context)) return Result.success();

        try {
            JSONArray notices = fetchNotices();
            if (!isStopped()) postNotices(context, enabledSince, notices);
            return Result.success();
        } catch (Exception error) {
            android.util.Log.w("RyvenAnnouncements", "Could not refresh announcements", error);
            return Result.retry();
        }
    }

    static void postNotices(Context context, long enabledSince, JSONArray notices) throws Exception {
        var prefs = preferences(context);
        long installed = PackageInfoCompat.getLongVersionCode(
            context.getPackageManager().getPackageInfo(context.getPackageName(), 0));
        synchronized (SETTINGS_LOCK) {
            if (enabledSince == 0 || prefs.getLong("enabledSince", 0) != enabledSince || !notificationsAllowed(context)) return;
            var seen = new LinkedHashSet<String>();
            var saved = new JSONArray(prefs.getString("seen", "[]"));
            for (int i = 0; i < saved.length(); i++) seen.add(saved.getString(i));

            var inbox = new java.util.LinkedHashMap<String, JSONObject>();
            var previous = new JSONArray(prefs.getString("inbox", "[]"));
            for (int i = 0; i < previous.length(); i++) { var item = previous.getJSONObject(i); inbox.put(item.getString("id"), item); }
            for (int i = notices.length() - 1; i >= 0; i--) {
                var notice = notices.getJSONObject(i);
                var id = notice.getString("id");
                if (NOTICE_URL.matcher(notice.getString("url")).matches()) inbox.put(id, notice);
                if (notice.getLong("publishedAt") <= enabledSince || seen.contains(id)
                    || (notice.has("versionCode") && notice.getLong("versionCode") <= installed)) continue;
                if (showNotification(context, notice)) seen.add(id);
            }
            while (seen.size() > 128) seen.remove(seen.iterator().next());
            while (inbox.size() > 128) inbox.remove(inbox.keySet().iterator().next());
            prefs.edit().putString("seen", new JSONArray(seen).toString()).putString("inbox", new JSONArray(inbox.values()).toString()).apply();
        }
    }

    private JSONArray fetchNotices() throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(FEED).openConnection();
        connection.setConnectTimeout(8000);
        connection.setReadTimeout(8000);
        try {
            if (connection.getResponseCode() != 200) throw new IOException("Announcement feed unavailable");
            try (var stream = connection.getInputStream(); var contents = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[8192];
                int length;
                while ((length = stream.read(buffer)) != -1) {
                    if (contents.size() + length > 262_144) throw new IOException("Announcement feed is too large");
                    contents.write(buffer, 0, length);
                }
                return new JSONObject(new String(contents.toByteArray(), StandardCharsets.UTF_8)).getJSONArray("notices");
            }
        } finally {
            connection.disconnect();
        }
    }

    private static boolean showNotification(Context context, JSONObject notice) throws Exception {
        String address = notice.getString("url");
        if (!NOTICE_URL.matcher(address).matches()) return false;

        postNotification(context, notice.getString("id"), notice.getString("title"), notice.getString("body"));
        return true;
    }

    static boolean postTestNotification(Context context) {
        if (!notificationsAllowed(context)) return false;
        postNotification(context, "ryven-local-test", "Ryven bildirim testi",
            "Bu telefon Ryven’in Android bildirimlerini gösterebiliyor.");
        return true;
    }

    static PendingIntent inboxIntent(Context context, String id) {
        Intent intent = new Intent(context, MainActivity.class)
            .setAction("xyz.wupard.ryven.NOTICE." + id)
            .putExtra("ryvenNotice", id)
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(context, 0, intent,
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static void postNotification(Context context, String id, String title, String body) {
        var action = inboxIntent(context, id);
        var notification = new NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(android.R.drawable.ic_popup_reminder)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setContentIntent(action)
            .setAutoCancel(true)
            .setOnlyAlertOnce(true)
            .build();
        context.getSystemService(NotificationManager.class).notify(id, 72, notification);
    }
}
