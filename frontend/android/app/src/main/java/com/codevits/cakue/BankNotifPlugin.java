package com.codevits.cakue;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;
import org.json.JSONObject;

@CapacitorPlugin(name = "BankNotif")
public class BankNotifPlugin extends Plugin {

    private static BankNotifPlugin instance = null;

    @Override
    public void load() {
        super.load();
        instance = this;
    }

    public static void emitCapturedToJs(JSONObject payload) {
        if (instance == null) return;
        try {
            JSObject data = new JSObject();
            data.put("packageName", payload.optString("packageName"));
            data.put("title", payload.optString("title"));
            data.put("text", payload.optString("text"));
            instance.notifyListeners("bankNotificationCaptured", data);
        } catch (Exception ignored) {}
    }

    private boolean isListenerGranted() {
        String pkgName = getContext().getPackageName();
        String flat = Settings.Secure.getString(getContext().getContentResolver(), "enabled_notification_listeners");
        if (flat == null || flat.isEmpty()) return false;
        String[] names = flat.split(":");
        for (String name : names) {
            ComponentName cn = ComponentName.unflattenFromString(name);
            if (cn != null && pkgName.equals(cn.getPackageName())) {
                return true;
            }
        }
        return false;
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        SharedPreferences prefs = getContext().getSharedPreferences(BankNotifListenerService.PREFS_NAME, Context.MODE_PRIVATE);
        int pendingCount = 0;
        try {
            JSONArray arr = new JSONArray(prefs.getString("pending_notifs", "[]"));
            pendingCount = arr.length();
        } catch (Exception ignored) {}

        JSObject res = new JSObject();
        res.put("granted", isListenerGranted());
        res.put("enabled", prefs.getBoolean("enabled", false));
        res.put("pendingCount", pendingCount);
        res.put("androidSdk", Build.VERSION.SDK_INT);
        call.resolve(res);
    }

    @PluginMethod
    public void configure(PluginCall call) {
        SharedPreferences prefs = getContext().getSharedPreferences(BankNotifListenerService.PREFS_NAME, Context.MODE_PRIVATE);
        SharedPreferences.Editor ed = prefs.edit();
        if (call.hasOption("serverUrl")) ed.putString("serverUrl", call.getString("serverUrl", ""));
        if (call.hasOption("authToken")) ed.putString("authToken", call.getString("authToken", ""));
        if (call.hasOption("ownerEmail")) ed.putString("ownerEmail", call.getString("ownerEmail", ""));
        if (call.hasOption("enabled")) ed.putBoolean("enabled", Boolean.TRUE.equals(call.getBoolean("enabled", false)));
        ed.apply();

        JSObject res = new JSObject();
        res.put("success", true);
        res.put("granted", isListenerGranted());
        call.resolve(res);
    }

    @PluginMethod
    public void openNotificationSettings(PluginCall call) {
        Intent intent = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        call.resolve();
    }

    @PluginMethod
    public void openAppInfoSettings(PluginCall call) {
        Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
        intent.setData(Uri.parse("package:" + getContext().getPackageName()));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        call.resolve();
    }

    @PluginMethod
    public void flushPending(PluginCall call) {
        new Thread(() -> {
            SharedPreferences prefs = getContext().getSharedPreferences(BankNotifListenerService.PREFS_NAME, Context.MODE_PRIVATE);
            String token = prefs.getString("authToken", "");
            String serverUrl = prefs.getString("serverUrl", "");
            String ownerEmail = prefs.getString("ownerEmail", "");
            int flushed = 0;

            try {
                JSONArray arr = new JSONArray(prefs.getString("pending_notifs", "[]"));
                JSONArray remaining = new JSONArray();
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject item = arr.getJSONObject(i);
                    if (!token.isEmpty() && !serverUrl.isEmpty() && BankNotifListenerService.postCapture(serverUrl, token, ownerEmail, item)) {
                        flushed++;
                    } else {
                        remaining.put(item);
                    }
                }
                prefs.edit().putString("pending_notifs", remaining.toString()).apply();
            } catch (Exception ignored) {}

            JSObject res = new JSObject();
            res.put("flushed", flushed);
            call.resolve(res);
        }).start();
    }
}
