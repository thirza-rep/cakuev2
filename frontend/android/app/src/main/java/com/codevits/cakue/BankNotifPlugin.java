package com.codevits.cakue;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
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
    private static final String TEST_CHANNEL_ID = "cakue_bank_test";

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
        res.put("lastCapturedAt", prefs.getLong("lastCapturedAt", 0L));
        res.put("lastPackage", prefs.getString("lastPackage", ""));
        res.put("lastTitle", prefs.getString("lastTitle", ""));
        res.put("lastPostStatus", prefs.getString("lastPostStatus", ""));
        res.put("lastError", prefs.getString("lastError", ""));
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
    public void triggerTestNotification(PluginCall call) {
        Context ctx = getContext();
        if (Build.VERSION.SDK_INT >= 33) {
            int perm = ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS);
            if (perm != PackageManager.PERMISSION_GRANTED) {
                if (getActivity() != null) {
                    ActivityCompat.requestPermissions(getActivity(), new String[]{Manifest.permission.POST_NOTIFICATIONS}, 4401);
                }
                JSObject res = new JSObject();
                res.put("success", false);
                res.put("needsPermission", true);
                res.put("message", "Izinkan notifikasi untuk CAKUE terlebih dahulu, lalu ketuk tombol tes sekali lagi.");
                call.resolve(res);
                return;
            }
        }

        if (!isListenerGranted()) {
            JSObject res = new JSObject();
            res.put("success", false);
            res.put("message", "Izin Akses Notifikasi (Notification Listener) belum aktif. Aktifkan CAKUE Auto-Rekap Mutasi terlebih dahulu.");
            call.resolve(res);
            return;
        }

        try {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                NotificationChannel ch = new NotificationChannel(
                    TEST_CHANNEL_ID,
                    "Uji Notifikasi Auto-Rekap Bank",
                    NotificationManager.IMPORTANCE_HIGH
                );
                nm.createNotificationChannel(ch);
            }

            String amountSample = call.getString("amount", "75.000");
            String bodyText = call.getString("text", "Pembayaran QRIS GoBiz diterima sebesar Rp " + amountSample + " dari Pelanggan Uji HP");
            Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(ctx, TEST_CHANNEL_ID)
                : new Notification.Builder(ctx);

            Notification notif = builder
                .setSmallIcon(ctx.getApplicationInfo().icon)
                .setContentTitle("[CAKUE TEST] GoBiz QRIS")
                .setContentText(bodyText)
                .setAutoCancel(true)
                .build();

            int notifId = (int) (System.currentTimeMillis() % 100000);
            nm.notify(notifId, notif);

            JSObject res = new JSObject();
            res.put("success", true);
            res.put("message", "Notifikasi OS asli dikirim! Tunggu 1-2 detik untuk ditangkap Listener.");
            call.resolve(res);
        } catch (Exception e) {
            JSObject res = new JSObject();
            res.put("success", false);
            res.put("message", "Gagal memicu notifikasi OS: " + e.getMessage());
            call.resolve(res);
        }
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
