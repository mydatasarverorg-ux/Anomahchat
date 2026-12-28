package com.mahimuhtasim.anomahchat;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.media.AudioAttributes;
import android.media.MediaScannerConnection;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.PermissionRequest;
import android.webkit.URLUtil;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.URL;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class MainActivity extends BridgeActivity {
    private static final int RUNTIME_PERMISSIONS_REQUEST_CODE = 1001;
    private static final int NOTIFICATION_PERMISSION_REQUEST_CODE = 1002;
    private static final int MEDIA_PERMISSIONS_REQUEST_CODE = 1003;
    private static final String PREFS_NAME = "anomah_native_prefs";
    private static final String KEY_ASKED_NOTIF_PERM = "asked_notif_perm";
    private static final String CHANNEL_MESSAGES_ID = "anomah_messages";
    private static final String CHANNEL_CALLS_ID = "anomah_calls";
    private static final String ALLOWED_RELEASE_PREFIX = "https://github.com/mydatasarverorg-ux/Anomahchat/releases/";
    private BroadcastReceiver downloadCompleteReceiver = null;
    private long activeDownloadId = -1;
    private String activeExpectedSha256 = "";
    private PermissionRequest pendingWebPermissionRequest = null;

    private boolean isAllowedReleaseUrl(String url) {
        if (url == null) return false;
        String trimmed = url.trim();
        if (!trimmed.startsWith(ALLOWED_RELEASE_PREFIX)) return false;
        try {
            Uri uri = Uri.parse(trimmed);
            String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase() : "";
            String host = uri.getHost() != null ? uri.getHost().toLowerCase() : "";
            String userInfo = uri.getUserInfo();
            String path = uri.getPath() != null ? uri.getPath() : "";
            return "https".equals(scheme)
                    && "github.com".equals(host)
                    && (userInfo == null || userInfo.isEmpty())
                    && path.startsWith("/mydatasarverorg-ux/Anomahchat/releases/")
                    && !trimmed.contains("..")
                    && !trimmed.contains("@");
        } catch (Exception e) {
            return false;
        }
    }

    private boolean isTrustedWebOrigin(Uri origin) {
        if (origin == null) return false;
        String scheme = origin.getScheme() != null ? origin.getScheme().toLowerCase() : "";
        String host = origin.getHost() != null ? origin.getHost().toLowerCase() : "";
        if ("capacitor".equals(scheme) || "ionic".equals(scheme)) {
            return true;
        }
        if ("https".equals(scheme) || "http".equals(scheme)) {
            return "mydatasarverorg-ux.github.io".equals(host)
                    || "localhost".equals(host)
                    || "127.0.0.1".equals(host);
        }
        return false;
    }

    private boolean isAllowedOAuthPopupUrl(Uri uri) {
        if (uri == null) return false;
        String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase() : "";
        if ("about".equals(scheme)) {
            return true;
        }
        if (!"https".equals(scheme)) {
            return false;
        }
        String host = uri.getHost() != null ? uri.getHost().toLowerCase() : "";
        if (host.isEmpty()) {
            return false;
        }
        return "google.com".equals(host)
                || host.endsWith(".google.com")
                || host.matches(".*\\.google\\.[a-z]{2,3}(\\.[a-z]{2})?$")
                || "youtube.com".equals(host)
                || host.endsWith(".youtube.com")
                || "googleusercontent.com".equals(host)
                || host.endsWith(".googleusercontent.com")
                || "gstatic.com".equals(host)
                || host.endsWith(".gstatic.com")
                || "googleapis.com".equals(host)
                || host.endsWith(".googleapis.com")
                || "withgoogle.com".equals(host)
                || host.endsWith(".withgoogle.com")
                || "pki.goog".equals(host)
                || host.endsWith(".pki.goog")
                || host.endsWith(".firebaseapp.com")
                || host.endsWith(".web.app")
                || "mydatasarverorg-ux.github.io".equals(host);
    }

    private String resolveOAuthSafeUserAgent(Context context) {
        String fallback = "Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
        try {
            String defUa = WebSettings.getDefaultUserAgent(context);
            if (defUa != null && !defUa.trim().isEmpty()) {
                String cleaned = defUa
                        .replace("; wv)", ")")
                        .replace("; wv;", ";")
                        .replace(" wv)", ")")
                        .replace("Version/4.0 ", "");
                if (!cleaned.trim().isEmpty()) {
                    return cleaned;
                }
            }
        } catch (Exception ignored) {
        }
        return fallback;
    }

    private String computeStreamSha256(InputStream is) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] buffer = new byte[8192];
            int read;
            while ((read = is.read(buffer)) != -1) {
                digest.update(buffer, 0, read);
            }
            byte[] hash = digest.digest();
            StringBuilder hex = new StringBuilder();
            for (byte b : hash) {
                hex.append(String.format("%02x", b));
            }
            return hex.toString();
        } catch (Exception e) {
            return null;
        }
    }

    // Fail-closed: refuse installation unless expectedSha256 is a valid 64-char hex digest matching the downloaded APK
    private boolean verifyDownloadedApkSha256(Uri downloadedUri, File fallbackFile, String expectedSha256) {
        if (expectedSha256 == null) return false;
        String cleanExpected = expectedSha256.trim().toLowerCase();
        if (!cleanExpected.matches("^[a-f0-9]{64}$")) {
            return false;
        }

        InputStream is = null;
        try {
            if (downloadedUri != null) {
                is = getContentResolver().openInputStream(downloadedUri);
            }
            if (is == null && fallbackFile != null && fallbackFile.exists()) {
                is = new FileInputStream(fallbackFile);
            }
            if (is == null) return false;

            String computed = computeStreamSha256(is);
            return computed != null && computed.equalsIgnoreCase(cleanExpected);
        } catch (Exception e) {
            return false;
        } finally {
            if (is != null) {
                try {
                    is.close();
                } catch (Exception ignored) {
                }
            }
        }
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        try {
            cleanOldUpdateFiles();

            Window window = getWindow();
            WindowCompat.setDecorFitsSystemWindows(window, false);

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
                window.clearFlags(WindowManager.LayoutParams.FLAG_TRANSLUCENT_STATUS);
                window.setStatusBarColor(Color.parseColor("#0b1120"));
                window.setNavigationBarColor(Color.parseColor("#0b1120"));
            }

            WindowInsetsControllerCompat insetsController = WindowCompat.getInsetsController(window, window.getDecorView());
            if (insetsController != null) {
                insetsController.setAppearanceLightStatusBars(false);
                insetsController.setAppearanceLightNavigationBars(false);
            }

            // Apply real system-bar, cutout, and keyboard insets natively for Android 15+ (targetSdk 35) edge-to-edge
            final View contentRoot = findViewById(android.R.id.content);
            if (contentRoot != null) {
                contentRoot.setBackgroundColor(Color.parseColor("#0b1120"));
                ViewCompat.setOnApplyWindowInsetsListener(contentRoot, (v, windowInsets) -> {
                    Insets bars = windowInsets.getInsets(
                            WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                    );
                    Insets ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
                    v.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, ime.bottom));
                    return WindowInsetsCompat.CONSUMED;
                });
                ViewCompat.requestApplyInsets(contentRoot);
            }

            createNotificationChannels();
            requestMissingRuntimePermissions();

            CookieManager cookieManager = CookieManager.getInstance();
            cookieManager.setAcceptCookie(true);

            WebView webView = getBridge().getWebView();
            if (webView != null) {
                webView.setFitsSystemWindows(false);
                cookieManager.setAcceptThirdPartyCookies(webView, true);
                WebSettings settings = webView.getSettings();
                settings.setJavaScriptEnabled(true);
                settings.setDomStorageEnabled(true);
                settings.setDatabaseEnabled(true);
                settings.setSupportMultipleWindows(true);
                settings.setJavaScriptCanOpenWindowsAutomatically(true);
                settings.setMediaPlaybackRequiresUserGesture(false);

                // Strip '; wv' dynamically from device WebView UA so Chromium version matches Sec-CH-UA headers without 403 disallowed_useragent
                final String standardChromeUA = resolveOAuthSafeUserAgent(MainActivity.this);
                settings.setUserAgentString(standardChromeUA);

                // Subclass BridgeWebChromeClient to preserve file chooser (onShowFileChooser) & JS dialogs while keeping trusted-origin media permissions
                webView.setWebChromeClient(new BridgeWebChromeClient(getBridge()) {
                    @Override
                    public void onPermissionRequest(final PermissionRequest request) {
                        runOnUiThread(new Runnable() {
                            @Override
                            public void run() {
                                if (request == null) return;
                                if (!isTrustedWebOrigin(request.getOrigin())) {
                                    request.deny();
                                    return;
                                }

                                List<String> missingAndroidPerms = new ArrayList<>();
                                String[] resources = request.getResources();
                                if (resources != null) {
                                    for (String res : resources) {
                                        if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res)) {
                                            if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.CAMERA)
                                                    != PackageManager.PERMISSION_GRANTED) {
                                                missingAndroidPerms.add(Manifest.permission.CAMERA);
                                            }
                                        } else if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)) {
                                            if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.RECORD_AUDIO)
                                                    != PackageManager.PERMISSION_GRANTED) {
                                                missingAndroidPerms.add(Manifest.permission.RECORD_AUDIO);
                                            }
                                        }
                                    }
                                }

                                if (missingAndroidPerms.isEmpty()) {
                                    request.grant(request.getResources());
                                } else {
                                    if (pendingWebPermissionRequest != null) {
                                        try {
                                            pendingWebPermissionRequest.deny();
                                        } catch (Exception ignored) {
                                        }
                                    }
                                    pendingWebPermissionRequest = request;
                                    ActivityCompat.requestPermissions(
                                            MainActivity.this,
                                            missingAndroidPerms.toArray(new String[0]),
                                            MEDIA_PERMISSIONS_REQUEST_CODE
                                    );
                                }
                            }
                        });
                    }

                    @Override
                    public boolean onCreateWindow(WebView view, boolean isDialog, boolean isUserGesture, android.os.Message resultMsg) {
                        final android.app.Dialog authDialog = new android.app.Dialog(MainActivity.this, android.R.style.Theme_DeviceDefault_Light_NoActionBar_Fullscreen);
                        final WebView authWebView = new WebView(MainActivity.this);
                        CookieManager authCookies = CookieManager.getInstance();
                        authCookies.setAcceptCookie(true);
                        authCookies.setAcceptThirdPartyCookies(authWebView, true);

                        WebSettings authSettings = authWebView.getSettings();
                        authSettings.setJavaScriptEnabled(true);
                        authSettings.setDomStorageEnabled(true);
                        authSettings.setDatabaseEnabled(true);
                        authSettings.setSupportMultipleWindows(false);
                        authSettings.setJavaScriptCanOpenWindowsAutomatically(true);
                        authSettings.setUserAgentString(standardChromeUA);

                        authWebView.setWebChromeClient(new WebChromeClient() {
                            @Override
                            public void onCloseWindow(WebView window) {
                                if (authDialog != null && authDialog.isShowing()) {
                                    authDialog.dismiss();
                                }
                            }
                        });

                        authWebView.setWebViewClient(new android.webkit.WebViewClient() {
                            @Override
                            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                                Uri targetUri = request != null ? request.getUrl() : null;
                                if (isAllowedOAuthPopupUrl(targetUri)) {
                                    return false;
                                }
                                if (targetUri != null && "intent".equalsIgnoreCase(targetUri.getScheme())) {
                                    try {
                                        String raw = targetUri.toString();
                                        int idx = raw.indexOf("S.browser_fallback_url=");
                                        if (idx != -1) {
                                            String rest = raw.substring(idx + "S.browser_fallback_url=".length());
                                            int endIdx = rest.indexOf(";");
                                            String encoded = endIdx != -1 ? rest.substring(0, endIdx) : rest;
                                            String decoded = Uri.decode(encoded);
                                            Uri fallbackUri = Uri.parse(decoded);
                                            if (isAllowedOAuthPopupUrl(fallbackUri)) {
                                                view.loadUrl(decoded);
                                                return true;
                                            }
                                        }
                                    } catch (Exception ignored) {
                                    }
                                    return true;
                                }
                                if (targetUri != null && "https".equalsIgnoreCase(targetUri.getScheme())) {
                                    try {
                                        Intent externalIntent = new Intent(Intent.ACTION_VIEW, targetUri);
                                        externalIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                                        startActivity(externalIntent);
                                    } catch (Exception ignored) {
                                    }
                                }
                                return true;
                            }

                            @Override
                            public void onPageFinished(WebView view, String url) {
                                super.onPageFinished(view, url);
                                try {
                                    CookieManager.getInstance().flush();
                                } catch (Exception ignored) {
                                }
                            }
                        });

                        authDialog.setOnDismissListener(d -> {
                            try {
                                CookieManager.getInstance().flush();
                            } catch (Exception ignored) {
                            }
                            try {
                                authWebView.stopLoading();
                                authWebView.loadUrl("about:blank");
                                authWebView.destroy();
                            } catch (Exception ignored) {
                            }
                        });

                        authDialog.setContentView(authWebView);
                        authDialog.show();

                        WebView.WebViewTransport transport = (WebView.WebViewTransport) resultMsg.obj;
                        transport.setWebView(authWebView);
                        resultMsg.sendToTarget();
                        return true;
                    }
                });

                // Allow official GitHub Releases APK downloads AND safe data: URL images/JSON
                webView.setDownloadListener(new android.webkit.DownloadListener() {
                    @Override
                    public void onDownloadStart(String url, String userAgent, String contentDisposition, String mimetype, long contentLength) {
                        try {
                            if (url != null && url.startsWith("data:")) {
                                int commaIdx = url.indexOf(',');
                                if (commaIdx > 5) {
                                    String header = url.substring(5, commaIdx);
                                    String payload = url.substring(commaIdx + 1);
                                    if (header.toLowerCase().contains(";base64")) {
                                        String parsedMime = header.split(";")[0].trim().toLowerCase();
                                        if (isAllowedDownloadMimeType(parsedMime)) {
                                            String guessedName = URLUtil.guessFileName(url, contentDisposition, parsedMime);
                                            String folder = parsedMime.startsWith("image/") ? "pictures" : "downloads";
                                            new Thread(() -> saveBase64Internal(payload, guessedName, parsedMime, folder)).start();
                                            return;
                                        }
                                    }
                                }
                            }
                            if (!isAllowedReleaseUrl(url)) {
                                Toast.makeText(MainActivity.this, "Blocked untrusted download link.", Toast.LENGTH_LONG).show();
                                return;
                            }
                            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                            startActivity(intent);
                        } catch (Exception e) {
                            e.printStackTrace();
                        }
                    }
                });

                webView.addJavascriptInterface(new AndroidUpdaterInterface(), "AndroidUpdater");
                webView.addJavascriptInterface(new AndroidNotificationInterface(), "AndroidNotifications");
                webView.addJavascriptInterface(new AndroidDownloaderInterface(), "AndroidDownloader");
            }
            handleNotificationIntent(getIntent());
            handleDeepLinkIntent(getIntent());
        } catch (Exception e) {
            e.printStackTrace();
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleNotificationIntent(intent);
        handleDeepLinkIntent(intent);
    }

    private void handleDeepLinkIntent(Intent intent) {
        if (intent == null) return;
        Uri data = intent.getData();
        if (data == null) return;
        if (!Intent.ACTION_VIEW.equals(intent.getAction())) return;

        String scheme = data.getScheme() != null ? data.getScheme().toLowerCase() : "";
        String host = data.getHost() != null ? data.getHost().toLowerCase() : "";
        boolean isAllowed = ("anomahchat".equals(scheme) && "open".equals(host))
                || ("https".equals(scheme) && "mydatasarverorg-ux.github.io".equals(host));
        if (!isAllowed) return;

        // Forward Firebase Passwordless Email Magic Link when opened via Android App Link
        final String modeParam = data.getQueryParameter("mode");
        final String oobCodeParam = data.getQueryParameter("oobCode");
        if ("signIn".equals(modeParam) && oobCodeParam != null && !oobCodeParam.trim().isEmpty()) {
            final String fullMagicUrl = data.toString();
            intent.setData(null);
            try {
                org.json.JSONObject magicPayload = new org.json.JSONObject();
                magicPayload.put("url", fullMagicUrl);
                final String magicJson = magicPayload.toString();
                runOnUiThread(() -> {
                    try {
                        WebView webView = getBridge().getWebView();
                        if (webView != null) {
                            webView.postDelayed(() -> {
                                String script = "window.__pendingMagicLinkUrl=" + magicJson + ".url;"
                                        + "window.dispatchEvent(new CustomEvent('anomah_magic_link',{detail:" + magicJson + "}));";
                                webView.evaluateJavascript(script, null);
                            }, 450);
                        }
                    } catch (Exception e) {
                        e.printStackTrace();
                    }
                });
            } catch (Exception e) {
                e.printStackTrace();
            }
            return;
        }

        final String chatParam = data.getQueryParameter("chat");
        final String groupParam = data.getQueryParameter("group");
        final String qrParam = data.getQueryParameter("qr");
        if ((chatParam == null || chatParam.trim().isEmpty()) && (groupParam == null || groupParam.trim().isEmpty())) {
            return;
        }

        intent.setData(null);

        try {
            org.json.JSONObject payload = new org.json.JSONObject();
            if (groupParam != null && !groupParam.trim().isEmpty()) {
                payload.put("type", "group");
                payload.put("value", groupParam.trim());
            } else {
                payload.put("type", "chat");
                payload.put("value", chatParam.trim());
            }
            payload.put("isQr", "1".equals(qrParam) || "true".equalsIgnoreCase(qrParam));
            final String jsonPayload = payload.toString();

            runOnUiThread(() -> {
                try {
                    WebView webView = getBridge().getWebView();
                    if (webView != null) {
                        webView.postDelayed(() -> {
                            String script = "window.__pendingDeepLink=" + jsonPayload + ";"
                                    + "window.dispatchEvent(new CustomEvent('anomah_deep_link',{detail:" + jsonPayload + "}));";
                            webView.evaluateJavascript(script, null);
                        }, 450);
                    }
                } catch (Exception e) {
                    e.printStackTrace();
                }
            });
        } catch (Exception e) {
            e.printStackTrace();
        }
    }

    private void handleNotificationIntent(Intent intent) {
        if (intent == null) return;
        final String chatId = intent.getStringExtra("openChatId");
        if (chatId == null || chatId.trim().isEmpty()) return;
        intent.removeExtra("openChatId");
        final String safeChatId = chatId.replaceAll("[^a-zA-Z0-9_-]", "");
        if (safeChatId.isEmpty()) return;
        runOnUiThread(() -> {
            try {
                WebView webView = getBridge().getWebView();
                if (webView != null) {
                    webView.postDelayed(() -> {
                        String quotedChatId = org.json.JSONObject.quote(safeChatId);
                        String script = "window.__pendingNotificationChatId=" + quotedChatId + ";"
                                + "window.dispatchEvent(new CustomEvent('anomah_open_chat_from_notification',{detail:{chatId:" + quotedChatId + "}}));";
                        webView.evaluateJavascript(script, null);
                    }, 400);
                }
            } catch (Exception e) {
                e.printStackTrace();
            }
        });
    }

    private void notifyNotificationPermissionChanged() {
        runOnUiThread(() -> {
            try {
                WebView webView = getBridge().getWebView();
                if (webView != null) {
                    webView.evaluateJavascript(
                            "window.dispatchEvent(new CustomEvent('anomah_notification_permission_changed'));",
                            null
                    );
                }
            } catch (Exception e) {
                e.printStackTrace();
            }
        });
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);

        if (requestCode == MEDIA_PERMISSIONS_REQUEST_CODE && pendingWebPermissionRequest != null) {
            final PermissionRequest req = pendingWebPermissionRequest;
            pendingWebPermissionRequest = null;
            runOnUiThread(() -> {
                try {
                    List<String> grantable = new ArrayList<>();
                    String[] requestedResources = req.getResources();
                    if (requestedResources != null) {
                        for (String res : requestedResources) {
                            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res)) {
                                if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.CAMERA)
                                        == PackageManager.PERMISSION_GRANTED) {
                                    grantable.add(res);
                                }
                            } else if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)) {
                                if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.RECORD_AUDIO)
                                        == PackageManager.PERMISSION_GRANTED) {
                                    grantable.add(res);
                                }
                            } else {
                                grantable.add(res);
                            }
                        }
                    }
                    if (!grantable.isEmpty()) {
                        req.grant(grantable.toArray(new String[0]));
                    } else {
                        req.deny();
                    }
                } catch (Exception ignored) {
                }
            });
        }

        if (requestCode == RUNTIME_PERMISSIONS_REQUEST_CODE || requestCode == NOTIFICATION_PERMISSION_REQUEST_CODE) {
            notifyNotificationPermissionChanged();
        }
    }

    private void requestMissingRuntimePermissions() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return;
        List<String> needed = new ArrayList<>();
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.RECORD_AUDIO);
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.MODIFY_AUDIO_SETTINGS) != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.MODIFY_AUDIO_SETTINGS);
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.CAMERA);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                needed.add(Manifest.permission.POST_NOTIFICATIONS);
                getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit().putBoolean(KEY_ASKED_NOTIF_PERM, true).apply();
            }
        }
        if (!needed.isEmpty()) {
            ActivityCompat.requestPermissions(this, needed.toArray(new String[0]), RUNTIME_PERMISSIONS_REQUEST_CODE);
        }
    }

    private void createNotificationChannels() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        NotificationChannel msgChannel = new NotificationChannel(
                CHANNEL_MESSAGES_ID,
                "Chat Messages",
                NotificationManager.IMPORTANCE_HIGH
        );
        msgChannel.setDescription("Real-time incoming chat messages");
        msgChannel.enableVibration(true);
        msgChannel.setVibrationPattern(new long[]{0, 220, 120, 220});
        nm.createNotificationChannel(msgChannel);

        NotificationChannel callChannel = new NotificationChannel(
                CHANNEL_CALLS_ID,
                "Incoming Calls",
                NotificationManager.IMPORTANCE_HIGH
        );
        callChannel.setDescription("Incoming 1-on-1 voice and video calls");
        callChannel.enableVibration(true);
        callChannel.setVibrationPattern(new long[]{0, 500, 300, 500, 300, 500});
        Uri ringtoneUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
        if (ringtoneUri != null) {
            AudioAttributes audioAttrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build();
            callChannel.setSound(ringtoneUri, audioAttrs);
        }
        nm.createNotificationChannel(callChannel);
    }

    private void cleanOldUpdateFiles() {
        try {
            File pubFile = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "AnomahChat-Update.apk");
            if (pubFile.exists()) {
                pubFile.delete();
            }
            File targetDir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
            if (targetDir != null) {
                File apkFile = new File(targetDir, "AnomahUpdate.apk");
                if (apkFile.exists()) {
                    apkFile.delete();
                }
            }
        } catch (Exception e) {
            e.printStackTrace();
        }
    }

    private void promptInstallFromUri(Uri uri) {
        try {
            if (uri != null) {
                Intent intent = new Intent(Intent.ACTION_VIEW);
                intent.setDataAndType(uri, "application/vnd.android.package-archive");
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(intent);
            }
        } catch (Exception e) {
            e.printStackTrace();
            Toast.makeText(MainActivity.this, "স্বয়ংক্রিয় ইনস্টলার চালুর সমস্যা: " + e.getMessage(), Toast.LENGTH_LONG).show();
        }
    }

    private void promptInstallApk(File apkFile) {
        try {
            if (apkFile != null && apkFile.exists()) {
                Uri apkUri = FileProvider.getUriForFile(
                        MainActivity.this,
                        getPackageName() + ".fileprovider",
                        apkFile
                );
                promptInstallFromUri(apkUri);
            } else {
                Toast.makeText(MainActivity.this, "আপডেট ফাইল পাওয়া যায়নি, অনুগ্রহ করে পুনরায় ডাউনলোড করুন।", Toast.LENGTH_LONG).show();
            }
        } catch (Exception e) {
            e.printStackTrace();
            Toast.makeText(MainActivity.this, "ইনস্টলার ওপেন করতে সমস্যা: " + e.getMessage(), Toast.LENGTH_LONG).show();
        }
    }

    private void notifyWebViewDownloadFinished() {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    WebView webView = getBridge().getWebView();
                    if (webView != null) {
                        webView.evaluateJavascript("if (window.onNativeApkDownloadComplete) { window.onNativeApkDownloadComplete(); }", null);
                    }
                } catch (Exception e) {
                    e.printStackTrace();
                }
            }
        });
    }

    private void notifyWebViewDownloadError(final String reasonCode) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    WebView webView = getBridge().getWebView();
                    if (webView != null) {
                        String safeCode = org.json.JSONObject.quote(
                                reasonCode != null ? reasonCode.replaceAll("[^a-zA-Z0-9_-]", "") : "unknown"
                        );
                        webView.evaluateJavascript("if (window.onNativeApkDownloadError) { window.onNativeApkDownloadError(" + safeCode + "); }", null);
                    }
                } catch (Exception e) {
                    e.printStackTrace();
                }
            }
        });
    }

    @Override
    public void onDestroy() {
        super.onDestroy();
        if (downloadCompleteReceiver != null) {
            try {
                unregisterReceiver(downloadCompleteReceiver);
            } catch (Exception e) {
                // ignore
            }
            downloadCompleteReceiver = null;
        }
    }

    public class AndroidUpdaterInterface {
        @android.webkit.JavascriptInterface
        public void openSystemDownload(String url) {
            try {
                if (!isAllowedReleaseUrl(url)) {
                    runOnUiThread(() -> Toast.makeText(MainActivity.this, "Untrusted update URL blocked.", Toast.LENGTH_LONG).show());
                    return;
                }
                Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(intent);
            } catch (Exception e) {
                e.printStackTrace();
            }
        }

        @android.webkit.JavascriptInterface
        public void installDownloadedApk() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    Uri downloadedUri = null;
                    android.app.DownloadManager manager = null;
                    try {
                        manager = (android.app.DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
                        if (manager != null && activeDownloadId != -1) {
                            downloadedUri = manager.getUriForDownloadedFile(activeDownloadId);
                        }
                    } catch (Exception e) {
                        e.printStackTrace();
                    }
                    File pubFile = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "AnomahChat-Update.apk");
                    if (!verifyDownloadedApkSha256(downloadedUri, pubFile, activeExpectedSha256)) {
                        try {
                            if (manager != null && activeDownloadId != -1) {
                                manager.remove(activeDownloadId);
                            }
                        } catch (Exception ignored) {
                        }
                        cleanOldUpdateFiles();
                        activeExpectedSha256 = "";
                        notifyWebViewDownloadError("sha256_mismatch");
                        Toast.makeText(MainActivity.this, "নিরাপত্তা সতর্কতা: APK SHA-256 যাচাই ব্যর্থ হয়েছে। ইনস্টল বাতিল করা হলো।", Toast.LENGTH_LONG).show();
                        return;
                    }
                    if (downloadedUri != null) {
                        promptInstallFromUri(downloadedUri);
                    } else {
                        promptInstallApk(pubFile);
                    }
                }
            });
        }

        @android.webkit.JavascriptInterface
        public void downloadAndInstall(final String url, final String versionName) {
            downloadAndInstall(url, versionName, "");
        }

        @android.webkit.JavascriptInterface
        public void downloadAndInstall(final String url, final String versionName, final String expectedSha256) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (!isAllowedReleaseUrl(url)) {
                        Toast.makeText(MainActivity.this, "অনুমোদিত সোর্স না হওয়ায় আপডেট বাতিল করা হয়েছে।", Toast.LENGTH_LONG).show();
                        notifyWebViewDownloadFinished();
                        return;
                    }

                    try {
                        cleanOldUpdateFiles();

                        Uri uri = Uri.parse(url);
                        android.app.DownloadManager.Request request = new android.app.DownloadManager.Request(uri);
                        request.setTitle("Anomah Chat Update v" + (versionName != null ? versionName : ""));
                        request.setDescription("Downloading latest in-app update...");
                        request.setNotificationVisibility(android.app.DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                        request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, "AnomahChat-Update.apk");
                        request.setMimeType("application/vnd.android.package-archive");

                        final android.app.DownloadManager manager = (android.app.DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
                        if (manager != null) {
                            if (downloadCompleteReceiver != null) {
                                try {
                                    unregisterReceiver(downloadCompleteReceiver);
                                } catch (Exception ignored) {
                                }
                            }

                            activeExpectedSha256 = expectedSha256 != null ? expectedSha256.trim().toLowerCase() : "";
                            activeDownloadId = manager.enqueue(request);

                            downloadCompleteReceiver = new BroadcastReceiver() {
                                @Override
                                public void onReceive(Context context, Intent intent) {
                                    if (intent == null || !android.app.DownloadManager.ACTION_DOWNLOAD_COMPLETE.equals(intent.getAction())) {
                                        return;
                                    }
                                    long id = intent.getLongExtra(android.app.DownloadManager.EXTRA_DOWNLOAD_ID, -1);
                                    if (id == activeDownloadId && id != -1) {
                                        boolean downloadSucceeded = false;
                                        boolean sourceAllowed = false;
                                        android.database.Cursor cursor = null;
                                        try {
                                            android.app.DownloadManager.Query q = new android.app.DownloadManager.Query().setFilterById(activeDownloadId);
                                            cursor = manager.query(q);
                                            if (cursor != null && cursor.moveToFirst()) {
                                                int statusIdx = cursor.getColumnIndex(android.app.DownloadManager.COLUMN_STATUS);
                                                if (statusIdx >= 0 && cursor.getInt(statusIdx) == android.app.DownloadManager.STATUS_SUCCESSFUL) {
                                                    downloadSucceeded = true;
                                                }
                                                int uriIdx = cursor.getColumnIndex(android.app.DownloadManager.COLUMN_URI);
                                                if (uriIdx >= 0) {
                                                    sourceAllowed = isAllowedReleaseUrl(cursor.getString(uriIdx));
                                                }
                                            }
                                        } catch (Exception ignored) {
                                        } finally {
                                            if (cursor != null) {
                                                cursor.close();
                                            }
                                        }

                                        if (!downloadSucceeded || !sourceAllowed) {
                                            try {
                                                manager.remove(activeDownloadId);
                                            } catch (Exception ignored) {
                                            }
                                            cleanOldUpdateFiles();
                                            activeExpectedSha256 = "";
                                            notifyWebViewDownloadError(sourceAllowed ? "download_failed" : "untrusted_source");
                                            Toast.makeText(MainActivity.this, "আপডেট ডাউনলোড সম্পন্ন হয়নি। অনুগ্রহ করে আবার চেষ্টা করুন।", Toast.LENGTH_LONG).show();
                                            return;
                                        }

                                        Uri downloadedUri = manager.getUriForDownloadedFile(activeDownloadId);
                                        File pubFile = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "AnomahChat-Update.apk");

                                        if (!verifyDownloadedApkSha256(downloadedUri, pubFile, activeExpectedSha256)) {
                                            try {
                                                manager.remove(activeDownloadId);
                                            } catch (Exception ignored) {
                                            }
                                            cleanOldUpdateFiles();
                                            activeExpectedSha256 = "";
                                            notifyWebViewDownloadError("sha256_mismatch");
                                            Toast.makeText(MainActivity.this, "নিরাপত্তা সতর্কতা: APK SHA-256 যাচাই ব্যর্থ হয়েছে। ইনস্টল বাতিল করা হলো।", Toast.LENGTH_LONG).show();
                                            return;
                                        }

                                        notifyWebViewDownloadFinished();

                                        if (downloadedUri != null) {
                                            promptInstallFromUri(downloadedUri);
                                        } else {
                                            promptInstallApk(pubFile);
                                        }
                                    }
                                }
                            };

                            ContextCompat.registerReceiver(
                                    MainActivity.this,
                                    downloadCompleteReceiver,
                                    new IntentFilter(android.app.DownloadManager.ACTION_DOWNLOAD_COMPLETE),
                                    ContextCompat.RECEIVER_EXPORTED
                            );

                            Toast.makeText(MainActivity.this, "ইন-অ্যাপ আপডেট ডাউনলোড শুরু হয়েছে...", Toast.LENGTH_SHORT).show();
                        }
                    } catch (Exception e) {
                        e.printStackTrace();
                        openSystemDownload(url);
                    }
                }
            });
        }

        @android.webkit.JavascriptInterface
        public void downloadWithManager(final String url) {
            Toast.makeText(MainActivity.this, "নিরাপত্তা যাচাইয়ের জন্য ব্রাউজার থেকে ডাউনলোড চালু করা হচ্ছে।", Toast.LENGTH_SHORT).show();
            openSystemDownload(url);
        }
    }

    public class AndroidNotificationInterface {
        @android.webkit.JavascriptInterface
        public boolean hasPermission() {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.POST_NOTIFICATIONS)
                        != PackageManager.PERMISSION_GRANTED) {
                    return false;
                }
            }
            return NotificationManagerCompat.from(MainActivity.this).areNotificationsEnabled();
        }

        @android.webkit.JavascriptInterface
        public void requestPermission() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    boolean granted = ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.POST_NOTIFICATIONS)
                            == PackageManager.PERMISSION_GRANTED;
                    if (!granted) {
                        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
                        boolean askedBefore = prefs.getBoolean(KEY_ASKED_NOTIF_PERM, false);
                        boolean shouldShowRationale = ActivityCompat.shouldShowRequestPermissionRationale(
                                MainActivity.this,
                                Manifest.permission.POST_NOTIFICATIONS
                        );
                        if (!askedBefore || shouldShowRationale) {
                            prefs.edit().putBoolean(KEY_ASKED_NOTIF_PERM, true).apply();
                            ActivityCompat.requestPermissions(
                                    MainActivity.this,
                                    new String[]{Manifest.permission.POST_NOTIFICATIONS},
                                    NOTIFICATION_PERMISSION_REQUEST_CODE
                            );
                            return;
                        }
                    }
                }

                if (!NotificationManagerCompat.from(MainActivity.this).areNotificationsEnabled()) {
                    try {
                        Intent settingsIntent = new Intent();
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                            settingsIntent.setAction(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                            settingsIntent.putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
                        } else {
                            settingsIntent.setAction(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                            settingsIntent.setData(Uri.fromParts("package", getPackageName(), null));
                        }
                        settingsIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(settingsIntent);
                    } catch (Exception e) {
                        e.printStackTrace();
                    }
                }
            });
        }

        @android.webkit.JavascriptInterface
        public void showNotification(
                final String notifId,
                final String title,
                final String body,
                final String type,
                final String chatId
        ) {
            runOnUiThread(() -> {
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.POST_NOTIFICATIONS)
                                != PackageManager.PERMISSION_GRANTED) {
                            return;
                        }
                    }

                    boolean isCall = "call".equalsIgnoreCase(type);
                    String channelId = isCall ? CHANNEL_CALLS_ID : CHANNEL_MESSAGES_ID;
                    String key = (notifId != null && !notifId.isEmpty()) ? notifId : (chatId != null ? chatId : "anomah");
                    int intId = (key.hashCode() & 0x7fffffff);

                    Intent launchIntent = new Intent(MainActivity.this, MainActivity.class);
                    launchIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                    if (chatId != null && !chatId.isEmpty()) {
                        launchIntent.putExtra("openChatId", chatId);
                    }

                    int pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT;
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        pendingFlags |= PendingIntent.FLAG_IMMUTABLE;
                    }
                    PendingIntent pendingIntent = PendingIntent.getActivity(
                            MainActivity.this,
                            intId,
                            launchIntent,
                            pendingFlags
                    );

                    NotificationCompat.Builder builder = new NotificationCompat.Builder(MainActivity.this, channelId)
                            .setSmallIcon(R.mipmap.ic_launcher)
                            .setContentTitle(title != null && !title.isEmpty() ? title : "Anomah Chat")
                            .setContentText(body != null ? body : "")
                            .setStyle(new NotificationCompat.BigTextStyle().bigText(body != null ? body : ""))
                            .setPriority(NotificationCompat.PRIORITY_HIGH)
                            .setAutoCancel(true)
                            .setContentIntent(pendingIntent);

                    if (isCall) {
                        builder.setCategory(NotificationCompat.CATEGORY_CALL);
                        Uri ringUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
                        if (ringUri != null) {
                            builder.setSound(ringUri);
                        }
                        builder.setVibrate(new long[]{0, 500, 300, 500});
                    } else {
                        builder.setCategory(NotificationCompat.CATEGORY_MESSAGE);
                        Uri msgSound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
                        if (msgSound != null) {
                            builder.setSound(msgSound);
                        }
                    }

                    NotificationManagerCompat.from(MainActivity.this).notify(intId, builder.build());
                } catch (Exception e) {
                    e.printStackTrace();
                }
            });
        }

        @android.webkit.JavascriptInterface
        public void cancelNotification(final String notifId) {
            if (notifId == null || notifId.isEmpty()) return;
            runOnUiThread(() -> {
                try {
                    int intId = (notifId.hashCode() & 0x7fffffff);
                    NotificationManagerCompat.from(MainActivity.this).cancel(intId);
                } catch (Exception e) {
                    e.printStackTrace();
                }
            });
        }
    }

    private static class ChunkedTransfer {
        final String fileName;
        final String mimeType;
        final String targetFolder;
        final StringBuilder buffer = new StringBuilder();

        ChunkedTransfer(String fileName, String mimeType, String targetFolder) {
            this.fileName = fileName;
            this.mimeType = mimeType;
            this.targetFolder = targetFolder;
        }
    }

    private final Map<String, ChunkedTransfer> pendingChunkTransfers =
            Collections.synchronizedMap(new HashMap<>());

    private boolean isAllowedDownloadMimeType(String mimeType) {
        if (mimeType == null) return false;
        String lower = mimeType.trim().toLowerCase();
        return "image/png".equals(lower)
                || "image/jpeg".equals(lower)
                || "image/jpg".equals(lower)
                || "image/webp".equals(lower)
                || "image/gif".equals(lower)
                || "application/json".equals(lower)
                || "text/plain".equals(lower);
    }

    private String sanitizeFileName(String rawName, String mimeType) {
        String clean = rawName != null ? rawName.trim() : "";
        clean = clean.replaceAll("[\\\\/:*?\"<>|\\x00-\\x1f]+", "-")
                .replaceAll("\\.{2,}", ".")
                .replaceAll("^\\.+", "");
        String expectedExt = ".jpg";
        String lowerMime = mimeType != null ? mimeType.trim().toLowerCase() : "";
        if ("application/json".equals(lowerMime)) expectedExt = ".json";
        else if ("text/plain".equals(lowerMime)) expectedExt = ".txt";
        else if ("image/png".equals(lowerMime)) expectedExt = ".png";
        else if ("image/webp".equals(lowerMime)) expectedExt = ".webp";
        else if ("image/gif".equals(lowerMime)) expectedExt = ".gif";

        // Strip any untrusted or mismatched trailing extension so MIME type governs the saved file extension
        String lower = clean.toLowerCase();
        if (lower.matches(".*\\.[a-z0-9]{1,8}$")) {
            boolean matchesExpected = lower.endsWith(expectedExt)
                    || (".jpg".equals(expectedExt) && lower.endsWith(".jpeg"));
            if (!matchesExpected) {
                int lastDot = clean.lastIndexOf('.');
                clean = lastDot > 0 ? clean.substring(0, lastDot) : clean;
            }
        }
        if (clean.length() > 100) {
            clean = clean.substring(0, 100);
        }
        clean = clean.replaceAll("[.\\s]+$", "");
        if (clean.isEmpty()) {
            clean = "anomah-" + System.currentTimeMillis();
        }
        lower = clean.toLowerCase();
        boolean hasValidExt = lower.endsWith(expectedExt)
                || (".jpg".equals(expectedExt) && lower.endsWith(".jpeg"));
        if (!hasValidExt) {
            clean += expectedExt;
        }
        return clean;
    }

    private boolean isSafePublicHttpUrl(URL parsed) {
        if (parsed == null) return false;
        if (!"https".equalsIgnoreCase(parsed.getProtocol())) return false;
        String host = parsed.getHost();
        if (host == null || host.trim().isEmpty()) return false;
        String lowerHost = host.trim().toLowerCase();
        if ("localhost".equals(lowerHost) || lowerHost.endsWith(".local")) return false;
        try {
            InetAddress addr = InetAddress.getByName(host);
            if (addr.isAnyLocalAddress()
                    || addr.isLoopbackAddress()
                    || addr.isLinkLocalAddress()
                    || addr.isSiteLocalAddress()
                    || addr.isMulticastAddress()) {
                return false;
            }
        } catch (Exception e) {
            return false;
        }
        return true;
    }

    private void saveBase64Internal(String base64Data, String rawFileName, String rawMimeType, String targetFolder) {
        try {
            String mimeType = rawMimeType != null ? rawMimeType.trim().toLowerCase() : "application/octet-stream";
            if (!isAllowedDownloadMimeType(mimeType)) {
                runOnUiThread(() -> Toast.makeText(MainActivity.this, "Unsupported file type.", Toast.LENGTH_SHORT).show());
                return;
            }
            if (base64Data == null || base64Data.length() > 35_000_000) {
                runOnUiThread(() -> Toast.makeText(MainActivity.this, "File too large to save.", Toast.LENGTH_SHORT).show());
                return;
            }
            byte[] decoded = Base64.decode(base64Data, Base64.DEFAULT);
            if (decoded == null || decoded.length == 0) {
                runOnUiThread(() -> Toast.makeText(MainActivity.this, "Empty download data.", Toast.LENGTH_SHORT).show());
                return;
            }
            saveBytesToDevice(decoded, rawFileName, mimeType, targetFolder);
        } catch (Exception e) {
            e.printStackTrace();
            runOnUiThread(() -> Toast.makeText(MainActivity.this, "Download failed: " + e.getMessage(), Toast.LENGTH_LONG).show());
        }
    }

    private void saveBytesToDevice(byte[] bytes, String rawFileName, String rawMimeType, String targetFolder) {
        String mimeType = rawMimeType != null ? rawMimeType.trim().toLowerCase() : "image/jpeg";
        if ("image/jpg".equals(mimeType)) {
            mimeType = "image/jpeg";
        }
        if (!isAllowedDownloadMimeType(mimeType)) {
            runOnUiThread(() -> Toast.makeText(MainActivity.this, "Unsupported file type.", Toast.LENGTH_SHORT).show());
            return;
        }
        final String safeName = sanitizeFileName(rawFileName, mimeType);
        final boolean saveToPictures = "pictures".equalsIgnoreCase(targetFolder) && mimeType.startsWith("image/");

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentResolver resolver = getContentResolver();
                ContentValues values = new ContentValues();
                values.put(MediaStore.MediaColumns.DISPLAY_NAME, safeName);
                values.put(MediaStore.MediaColumns.MIME_TYPE, mimeType);
                String relDir = saveToPictures
                        ? Environment.DIRECTORY_PICTURES + "/Anomah Chat"
                        : Environment.DIRECTORY_DOWNLOADS + "/Anomah Chat";
                values.put(MediaStore.MediaColumns.RELATIVE_PATH, relDir);
                values.put(MediaStore.MediaColumns.IS_PENDING, 1);

                Uri collection = saveToPictures
                        ? MediaStore.Images.Media.EXTERNAL_CONTENT_URI
                        : MediaStore.Downloads.EXTERNAL_CONTENT_URI;
                Uri itemUri = resolver.insert(collection, values);
                if (itemUri == null) {
                    throw new IllegalStateException("MediaStore insert returned null.");
                }
                try (OutputStream out = resolver.openOutputStream(itemUri)) {
                    if (out == null) throw new IllegalStateException("Cannot open output stream.");
                    out.write(bytes);
                    out.flush();
                }
                values.clear();
                values.put(MediaStore.MediaColumns.IS_PENDING, 0);
                resolver.update(itemUri, values, null, null);

                final String toastMsg = saveToPictures
                        ? "গ্যালারিতে সেভ হয়েছে: Pictures/Anomah Chat/" + safeName
                        : "ডাউনলোড হয়েছে: Downloads/Anomah Chat/" + safeName;
                runOnUiThread(() -> Toast.makeText(MainActivity.this, toastMsg, Toast.LENGTH_LONG).show());
                return;
            }

            boolean hasLegacyPerm = ContextCompat.checkSelfPermission(
                    this,
                    Manifest.permission.WRITE_EXTERNAL_STORAGE
            ) == PackageManager.PERMISSION_GRANTED;

            if (hasLegacyPerm) {
                File baseDir = Environment.getExternalStoragePublicDirectory(
                        saveToPictures ? Environment.DIRECTORY_PICTURES : Environment.DIRECTORY_DOWNLOADS
                );
                File appDir = new File(baseDir, "Anomah Chat");
                if (!appDir.exists() && !appDir.mkdirs()) {
                    throw new IllegalStateException("Unable to create destination folder.");
                }
                File dest = new File(appDir, safeName);
                try (FileOutputStream fos = new FileOutputStream(dest)) {
                    fos.write(bytes);
                    fos.flush();
                }
                MediaScannerConnection.scanFile(
                        MainActivity.this,
                        new String[]{dest.getAbsolutePath()},
                        new String[]{mimeType},
                        null
                );
                final String toastMsg = saveToPictures
                        ? "গ্যালারিতে সেভ হয়েছে: Pictures/Anomah Chat/" + safeName
                        : "ডাউনলোড হয়েছে: Downloads/Anomah Chat/" + safeName;
                runOnUiThread(() -> Toast.makeText(MainActivity.this, toastMsg, Toast.LENGTH_LONG).show());
            } else {
                File fallbackDir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                if (fallbackDir == null) fallbackDir = getCacheDir();
                File dest = new File(fallbackDir, safeName);
                try (FileOutputStream fos = new FileOutputStream(dest)) {
                    fos.write(bytes);
                    fos.flush();
                }
                Uri shareUri = FileProvider.getUriForFile(
                        MainActivity.this,
                        getPackageName() + ".fileprovider",
                        dest
                );
                final String finalMime = mimeType;
                runOnUiThread(() -> {
                    Intent sendIntent = new Intent(Intent.ACTION_SEND);
                    sendIntent.setType(finalMime);
                    sendIntent.putExtra(Intent.EXTRA_STREAM, shareUri);
                    sendIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivity(Intent.createChooser(sendIntent, "Save or Share " + safeName));
                });
            }
        } catch (Exception e) {
            e.printStackTrace();
            runOnUiThread(() -> Toast.makeText(MainActivity.this, "সেভ করা যায়নি: " + e.getMessage(), Toast.LENGTH_LONG).show());
        }
    }

    public class AndroidDownloaderInterface {
        @android.webkit.JavascriptInterface
        public boolean isAvailable() {
            return true;
        }

        @android.webkit.JavascriptInterface
        public void saveBase64File(final String base64Data, final String fileName, final String mimeType, final String targetFolder) {
            new Thread(() -> saveBase64Internal(base64Data, fileName, mimeType, targetFolder)).start();
        }

        @android.webkit.JavascriptInterface
        public void beginChunkedSave(final String transferId, final String fileName, final String mimeType, final String targetFolder) {
            if (transferId == null || transferId.trim().isEmpty()) return;
            if (!isAllowedDownloadMimeType(mimeType)) return;
            if (pendingChunkTransfers.size() >= 8) {
                pendingChunkTransfers.clear();
            }
            pendingChunkTransfers.put(transferId, new ChunkedTransfer(fileName, mimeType, targetFolder));
        }

        @android.webkit.JavascriptInterface
        public void appendChunk(final String transferId, final String base64Chunk) {
            if (transferId == null || base64Chunk == null) return;
            ChunkedTransfer transfer = pendingChunkTransfers.get(transferId);
            if (transfer == null) return;
            synchronized (transfer) {
                if (transfer.buffer.length() + base64Chunk.length() <= 35_000_000) {
                    transfer.buffer.append(base64Chunk);
                }
            }
        }

        @android.webkit.JavascriptInterface
        public void commitChunkedSave(final String transferId) {
            if (transferId == null) return;
            final ChunkedTransfer transfer = pendingChunkTransfers.remove(transferId);
            if (transfer == null) return;
            final String fullBase64;
            synchronized (transfer) {
                fullBase64 = transfer.buffer.toString();
            }
            new Thread(() -> saveBase64Internal(fullBase64, transfer.fileName, transfer.mimeType, transfer.targetFolder)).start();
        }

        @android.webkit.JavascriptInterface
        public void downloadHttpFile(final String urlStr, final String fileName, final String fallbackMimeType, final String targetFolder) {
            new Thread(() -> {
                HttpURLConnection conn = null;
                try {
                    String currentUrl = urlStr != null ? urlStr.trim() : "";
                    for (int redirects = 0; redirects < 4; redirects++) {
                        URL parsed = new URL(currentUrl);
                        if (!isSafePublicHttpUrl(parsed)) {
                            runOnUiThread(() -> Toast.makeText(MainActivity.this, "অনিরাপদ ডাউনলোড লিংক ব্লক করা হয়েছে।", Toast.LENGTH_SHORT).show());
                            return;
                        }
                        conn = (HttpURLConnection) parsed.openConnection();
                        conn.setInstanceFollowRedirects(false);
                        conn.setConnectTimeout(15000);
                        conn.setReadTimeout(25000);
                        conn.setRequestProperty("User-Agent", "AnomahChat-Android/1.0");
                        int code = conn.getResponseCode();
                        if (code >= 300 && code < 400) {
                            String loc = conn.getHeaderField("Location");
                            conn.disconnect();
                            conn = null;
                            if (loc == null || loc.trim().isEmpty()) {
                                throw new IllegalStateException("Empty redirect location");
                            }
                            URL nextUrl = new URL(parsed, loc);
                            currentUrl = nextUrl.toString();
                            continue;
                        }
                        if (code < 200 || code >= 300) {
                            throw new IllegalStateException("HTTP " + code);
                        }
                        String contentType = conn.getContentType();
                        String resolvedMime = (contentType != null && !contentType.isEmpty())
                                ? contentType.split(";")[0].trim().toLowerCase()
                                : (fallbackMimeType != null ? fallbackMimeType.toLowerCase() : "image/jpeg");
                        if (!isAllowedDownloadMimeType(resolvedMime)) {
                            resolvedMime = isAllowedDownloadMimeType(fallbackMimeType) ? fallbackMimeType.toLowerCase() : "image/jpeg";
                        }

                        try (InputStream is = conn.getInputStream();
                             ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
                            byte[] buf = new byte[8192];
                            int read;
                            int total = 0;
                            while ((read = is.read(buf)) != -1) {
                                total += read;
                                if (total > 20 * 1024 * 1024) {
                                    throw new IllegalStateException("File exceeds 20MB limit");
                                }
                                baos.write(buf, 0, read);
                            }
                            saveBytesToDevice(baos.toByteArray(), fileName, resolvedMime, targetFolder);
                        }
                        return;
                    }
                    throw new IllegalStateException("Too many redirects");
                } catch (Exception e) {
                    e.printStackTrace();
                    runOnUiThread(() -> Toast.makeText(MainActivity.this, "ডাউনলোড ব্যর্থ: " + e.getMessage(), Toast.LENGTH_LONG).show());
                } finally {
                    if (conn != null) {
                        conn.disconnect();
                    }
                }
            }).start();
        }
    }
}
