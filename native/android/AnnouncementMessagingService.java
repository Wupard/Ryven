package xyz.wupard.ryven;

import android.content.Context;
import android.util.Log;
import androidx.annotation.NonNull;
import com.google.firebase.FirebaseApp;
import com.google.firebase.messaging.FirebaseMessaging;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import org.json.JSONArray;
import org.json.JSONObject;

public final class AnnouncementMessagingService extends FirebaseMessagingService {
    private static final String TOPIC = "ryven-announcements";
    private static Boolean requestedSubscription;

    static synchronized void syncSubscription(Context context, boolean enabled) {
        if (FirebaseApp.getApps(context).isEmpty() || Boolean.valueOf(enabled).equals(requestedSubscription)) return;
        requestedSubscription = enabled;
        var messaging = FirebaseMessaging.getInstance();
        var task = enabled ? messaging.subscribeToTopic(TOPIC) : messaging.unsubscribeFromTopic(TOPIC);
        task.addOnFailureListener(error -> clearFailedRequest(enabled));
    }

    private static synchronized void clearFailedRequest(boolean enabled) {
        if (Boolean.valueOf(enabled).equals(requestedSubscription)) requestedSubscription = null;
    }

    @Override
    public void onNewToken(@NonNull String token) {
        synchronized (AnnouncementMessagingService.class) {
            requestedSubscription = null;
            syncSubscription(this, AnnouncementWorker.preferences(this).getLong("enabledSince", 0) != 0);
        }
    }

    @Override
    public void onMessageReceived(@NonNull RemoteMessage message) {
        if (!TOPIC.equals(message.getFrom() == null ? "" : message.getFrom().replace("/topics/", ""))) return;
        try {
            var data = message.getData();
            long enabledSince = AnnouncementWorker.preferences(this).getLong("enabledSince", 0);
            if (enabledSince != 0 && "announcement".equals(data.get("type"))) {
                AnnouncementWorker.postNotices(this, enabledSince, new JSONArray().put(new JSONObject(data)));
            }
        } catch (Exception error) {
            Log.w("RyvenAnnouncements", "Could not display push announcement", error);
        }
    }
}
