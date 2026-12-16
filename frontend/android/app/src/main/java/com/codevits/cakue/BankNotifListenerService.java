package com.codevits.cakue;

import android.app.Notification;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONObject;

public class BankNotifListenerService extends NotificationListenerService {

    public static final String PREFS_NAME = "cakue_notif_prefs";
    private static final ExecutorService EXECUTOR = Executors.newSingleThreadExecutor();
    private static String lastSignature = "";
    private static long lastTimestamp = 0L;

    private static final Set<String> FINANCE_PACKAGE_HINTS = new HashSet<>(Arrays.asList(
        "bca", "bcadigital", "blu", "mandiri", "livin", "bri", "brimo", "bni", "wondr",
        "seabank", "bankbk", "jago", "jenius", "btpn", "bsi", "byond", "cimb", "octo",
        "permata", "danamon", "allo", "krom", "superbank", "neobank", "bankneo", "bnc",
        "gobiz", "grab", "gojek", "gopay", "ovo", "dana", "danabisnis", "shopee",
        "linkaja", "flip", "midtrans", "qris"
    ));

    private static final Set<String> SMS_EMAIL_HINTS = new HashSet<>(Arrays.asList(
        "messaging", "mms", "sms", "com.google.android.gm"
    ));

    private static final Set<String> FINANCIAL_TEXT_HINTS = new HashSet<>(Arrays.asList(
        "bca", "mandiri", "livin", "bri", "brimo", "bni", "wondr", "seabank", "jago",
        "bsi", "cimb", "permata", "danamon", "gopay", "ovo", "dana", "shopeepay",
        "qris", "gobiz", "mutasi", "transfer", "saldo"
    ));

    private boolean isFinancialPackage(String pkg) {
        if (pkg == null) return false;
        String lower = pkg.toLowerCase();
        for (String hint : FINANCE_PACKAGE_HINTS) {
            if (lower.contains(hint)) return true;
        }
        return false;
    }

    private boolean isSmsOrEmailPackage(String pkg) {
        if (pkg == null) return false;
        String lower = pkg.toLowerCase();
        for (String hint : SMS_EMAIL_HINTS) {
            if (lower.contains(hint)) return true;
        }
        return false;
    }

    private boolean looksLikeBankSmsOrEmail(String combined) {
        String lower = combined.toLowerCase();
        boolean hasCurrency = lower.contains("rp") || lower.contains("idr");
        if (!hasCurrency) return false;
        for (String kw : FINANCIAL_TEXT_HINTS) {
            if (lower.contains(kw)) return true;
        }
        return false;
    }

    private boolean containsBlockedOtpOrPromo(String fullText) {
        String lower = fullText.toLowerCase();
        return lower.contains("otp")
            || lower.contains("kode verifikasi")
            || lower.contains("jangan berikan")
            || lower.contains("jangan bagikan")
            || lower.contains("kode rahasia")
            || lower.contains("verification code")
            || lower.contains("cashback hingga")
            || lower.contains("gratis ongkir");
    }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        if (sbn == null) return;
        String pkg = sbn.getPackageName();

        Notification notif = sbn.getNotification();
        if (notif == null || notif.extras == null) return;

        Bundle extras = notif.extras;
        CharSequence titleCs = extras.getCharSequence(Notification.EXTRA_TITLE);
        CharSequence textCs = extras.getCharSequence(Notification.EXTRA_BIG_TEXT);
        if (textCs == null) textCs = extras.getCharSequence(Notification.EXTRA_TEXT);

        String title = titleCs != null ? titleCs.toString().trim() : "";
        String text = textCs != null ? textCs.toString().trim() : "";
        if (text.isEmpty() && title.isEmpty()) return;

        String combined = (title + " " + text).trim();
        boolean isSelfTest = "com.codevits.cakue".equals(pkg) && title.startsWith("[CAKUE TEST]");
        boolean isAllowedApp = isSelfTest
            || isFinancialPackage(pkg)
            || (isSmsOrEmailPackage(pkg) && looksLikeBankSmsOrEmail(combined));

        if (!isAllowedApp) return;
        if (containsBlockedOtpOrPromo(combined)) return;

        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        if (!isSelfTest && !prefs.getBoolean("enabled", false)) return;

        String token = prefs.getString("authToken", "");
        String serverUrl = prefs.getString("serverUrl", "");
        String ownerEmail = prefs.getString("ownerEmail", "");
        if (token.isEmpty() || serverUrl.isEmpty()) {
            prefs.edit()
                .putString("lastPackage", pkg)
                .putString("lastTitle", title)
                .putString("lastPostStatus", "NO_AUTH")
                .putString("lastError", "Buka aplikasi CAKUE dan login terlebih dahulu")
                .putLong("lastCapturedAt", System.currentTimeMillis())
                .apply();
            return;
        }

        long now = System.currentTimeMillis();
        String sig = pkg + "|" + combined;
        if (!isSelfTest && sig.equals(lastSignature) && (now - lastTimestamp) < 3500L) {
            return;
        }
        lastSignature = sig;
        lastTimestamp = now;

        String cleanTitle = isSelfTest ? title.replace("[CAKUE TEST] ", "").trim() : title;
        String src = isSelfTest ? "android_os_test" : "android_notif";
        EXECUTOR.execute(() -> sendOrQueue(prefs, serverUrl, token, ownerEmail, pkg, cleanTitle, text, src, now));
    }

    public static void sendOrQueue(SharedPreferences prefs, String serverUrl, String token, String ownerEmail,
                                   String pkg, String title, String text, String source, long timestampMs) {
        try {
            JSONObject payload = new JSONObject();
            payload.put("packageName", pkg);
            payload.put("title", title);
            payload.put("text", text);
            payload.put("source", source);
            payload.put("timestampMs", timestampMs);
            if ("android_os_test".equals(source)) {
                payload.put("forceIgnoreDuplicate", true);
            }

            PostResult result = postCaptureDetailed(serverUrl, token, ownerEmail, payload);
            prefs.edit()
                .putLong("lastCapturedAt", timestampMs)
                .putString("lastPackage", pkg)
                .putString("lastTitle", title)
                .putString("lastPostStatus", result.ok ? ("HTTP_" + result.code) : "QUEUED_OFFLINE")
                .putString("lastError", result.ok ? "" : result.error)
                .apply();

            if (result.ok) {
                BankNotifPlugin.emitCapturedToJs(payload);
            } else {
                queueOffline(prefs, payload);
            }
        } catch (Exception e) {
            prefs.edit()
                .putLong("lastCapturedAt", timestampMs)
                .putString("lastPackage", pkg)
                .putString("lastPostStatus", "ERROR")
                .putString("lastError", String.valueOf(e.getMessage()))
                .apply();
        }
    }

    public static boolean postCapture(String serverUrl, String token, String ownerEmail, JSONObject payload) {
        return postCaptureDetailed(serverUrl, token, ownerEmail, payload).ok;
    }

    private static class PostResult {
        boolean ok;
        int code;
        String error;
        PostResult(boolean ok, int code, String error) {
            this.ok = ok;
            this.code = code;
            this.error = error;
        }
    }

    private static PostResult postCaptureDetailed(String serverUrl, String token, String ownerEmail, JSONObject payload) {
        HttpURLConnection conn = null;
        try {
            String base = serverUrl.endsWith("/") ? serverUrl.substring(0, serverUrl.length() - 1) : serverUrl;
            String endpoint = base.endsWith("/api") ? base + "/finance/auto-capture" : base + "/api/finance/auto-capture";
            URL url = new URL(endpoint);
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("POST");
            conn.setConnectTimeout(8000);
            conn.setReadTimeout(10000);
            conn.setDoOutput(true);
            conn.setRequestProperty("Content-Type", "application/json");
            conn.setRequestProperty("Authorization", "Bearer " + token);
            if (ownerEmail != null && !ownerEmail.isEmpty()) {
                conn.setRequestProperty("X-Workspace-Email", ownerEmail);
            }
            byte[] bytes = payload.toString().getBytes(StandardCharsets.UTF_8);
            try (OutputStream os = conn.getOutputStream()) {
                os.write(bytes);
                os.flush();
            }
            int code = conn.getResponseCode();
            boolean ok = code >= 200 && code < 300;
            return new PostResult(ok, code, ok ? "" : ("HTTP status " + code));
        } catch (Exception e) {
            return new PostResult(false, 0, String.valueOf(e.getMessage()));
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private static synchronized void queueOffline(SharedPreferences prefs, JSONObject payload) {
        try {
            String raw = prefs.getString("pending_notifs", "[]");
            JSONArray arr = new JSONArray(raw);
            if (arr.length() >= 50) {
                arr.remove(0);
            }
            arr.put(payload);
            prefs.edit().putString("pending_notifs", arr.toString()).apply();
        } catch (Exception ignored) {}
    }
}
