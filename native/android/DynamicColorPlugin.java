package xyz.wupard.ryven;

import android.app.WallpaperManager;
import android.content.res.Configuration;
import android.content.res.Resources;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Locale;

@CapacitorPlugin(name = "RyvenDynamicColor")
public class DynamicColorPlugin extends Plugin {
    private WallpaperObserver observer;

    @PluginMethod
    public void getAppearance(PluginCall call) {
        call.resolve(readAppearance());
    }

    private JSObject readAppearance() {
        Resources resources = getContext().getResources();
        JSObject result = new JSObject();
        result.put("dark", (resources.getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
            == Configuration.UI_MODE_NIGHT_YES);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            result.put("light", palette(resources, false));
            result.put("night", palette(resources, true));
        }
        return result;
    }

    private JSObject palette(Resources resources, boolean dark) {
        JSObject colors = new JSObject();
        int[] accents = dark ? new int[]{200, 800, 700, 100} : new int[]{600, 0, 100, 900};
        String[] families = {"primary", "secondary", "tertiary"};
        for (int index = 0; index < families.length; index++) {
            String family = families[index];
            String androidFamily = "accent" + (index + 1);
            putColor(resources, colors, family, androidFamily, accents[0]);
            putColor(resources, colors, "on-" + family, androidFamily, accents[1]);
            putColor(resources, colors, family + "-container", androidFamily, accents[2]);
            putColor(resources, colors, "on-" + family + "-container", androidFamily, accents[3]);
        }
        putColor(resources, colors, "surface", "neutral1", dark ? 900 : 10);
        putColor(resources, colors, "surface-container", "neutral1", dark ? 800 : 100);
        putColor(resources, colors, "on-surface", "neutral1", dark ? 100 : 900);
        putColor(resources, colors, "on-surface-variant", "neutral2", dark ? 200 : 700);
        putColor(resources, colors, "outline", "neutral2", dark ? 600 : 400);
        return colors;
    }

    private void putColor(Resources resources, JSObject colors, String role, String family, int tone) {
        int id = resources.getIdentifier("system_" + family + "_" + tone, "color", "android");
        if (id != 0) {
            int color = resources.getColor(id, getContext().getTheme());
            colors.put(role, String.format(Locale.ROOT, "#%06x", color & 0xffffff));
        }
    }

    @Override
    protected void handleOnResume() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && observer == null) {
            observer = new WallpaperObserver(WallpaperManager.getInstance(getContext()),
                () -> notifyListeners("appearanceChange", readAppearance()));
            observer.start();
        }
        notifyListeners("appearanceChange", readAppearance());
    }

    @Override
    protected void handleOnPause() {
        if (observer != null) {
            observer.stop();
            observer = null;
        }
    }

    private static class WallpaperObserver {
        private final WallpaperManager manager;
        private final WallpaperManager.OnColorsChangedListener listener;
        private boolean listening;

        WallpaperObserver(WallpaperManager manager, Runnable changed) {
            this.manager = manager;
            this.listener = (colors, which) -> changed.run();
        }

        void start() {
            try {
                manager.addOnColorsChangedListener(listener, new Handler(Looper.getMainLooper()));
                listening = true;
            } catch (SecurityException unavailable) {
                // Restricted devices still refresh when the activity resumes.
            }
        }

        void stop() {
            if (listening) manager.removeOnColorsChangedListener(listener);
        }
    }

    @Override
    protected void handleOnConfigurationChanged(Configuration configuration) {
        notifyListeners("appearanceChange", readAppearance());
    }
}
