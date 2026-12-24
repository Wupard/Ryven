package xyz.wupard.ryven;

import android.content.Context;
import android.content.SharedPreferences;
import androidx.work.*;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.concurrent.TimeUnit;

@CapacitorPlugin(name = "WorkoutDeadline")
public class WorkoutDeadlinePlugin extends Plugin {
    private static SharedPreferences data(Context c, String scope) {
        return c.getSharedPreferences("session-" + android.net.Uri.encode(scope), Context.MODE_PRIVATE);
    }

    // Keep the snapshot outside WorkManager's 10 KB input limit. A changed set
    // replaces the snapshot without moving the original deadline.
    @PluginMethod
    public void track(PluginCall call) {
        synchronized (WorkoutDeadlinePlugin.class) {
            String scope = call.getString("scope");
            String id = call.getString("id");
            long due = call.getLong("due", 0L);
            SharedPreferences prefs = data(getContext(), scope);
            boolean scheduled = id.equals(prefs.getString("id", null));
            prefs.edit().putString("id", id).putString("snapshot", call.getString("snapshot"))
                .putLong("rest", call.getLong("rest", 0L)).putLong("due", due).apply();
            if (!scheduled) {
                OneTimeWorkRequest work = new OneTimeWorkRequest.Builder(Finish.class)
                    .setInputData(new Data.Builder().putString("scope", scope).putString("id", id).build())
                    .setInitialDelay(Math.max(0, due - System.currentTimeMillis()), TimeUnit.MILLISECONDS).build();
                WorkManager.getInstance(getContext()).enqueueUniqueWork("finish-" + scope, ExistingWorkPolicy.REPLACE, work);
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void pending(PluginCall call) {
        SharedPreferences prefs = data(getContext(), call.getString("scope"));
        JSObject result = new JSObject();
        result.put("snapshot", prefs.getString("pending", ""));
        call.resolve(result);
    }

    @PluginMethod
    public void clear(PluginCall call) {
        synchronized (WorkoutDeadlinePlugin.class) {
            String scope = call.getString("scope");
            SharedPreferences prefs = data(getContext(), scope);
            if (call.getString("id").equals(prefs.getString("id", null))) {
                prefs.edit().clear().apply();
                WorkManager.getInstance(getContext()).cancelUniqueWork("finish-" + scope);
            }
        }
        call.resolve();
    }

    public static class Finish extends Worker {
        public Finish(Context context, WorkerParameters params) { super(context, params); }

        @Override public Result doWork() {
            synchronized (WorkoutDeadlinePlugin.class) {
                SharedPreferences prefs = data(getApplicationContext(), getInputData().getString("scope"));
                if (!getInputData().getString("id").equals(prefs.getString("id", null))) return Result.success();
                if (System.currentTimeMillis() < prefs.getLong("due", 0)) return Result.retry();
                RestAlarmPlugin.clearWorkoutRest(getApplicationContext(), prefs.getLong("rest", 0));
                // Firebase sign-in lives in the WebView. Commit locally before the next authenticated sync.
                return prefs.edit().putString("pending", prefs.getString("snapshot", ""))
                    .remove("snapshot").commit() ? Result.success() : Result.retry();
            }
        }
    }
}
