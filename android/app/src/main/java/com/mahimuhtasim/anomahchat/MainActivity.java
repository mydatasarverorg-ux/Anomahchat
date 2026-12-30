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
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.media.AudioAttributes;
import android.media.MediaScannerConnection;
import android.media.RingtoneManager;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.PermissionRequest;
import android.webkit.SslErrorHandler;
import android.webkit.URLUtil;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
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
    private static final String KEY_LAST_BAR_BG_HEX = "last_bar_bg_hex";
    private static final String KEY_LAST_BAR_IS_LIGHT = "last_bar_is_light";
    private static final String CHANNEL_MESSAGES_ID = "anomah_messages";
    private static final String CHANNEL_CALLS_ID = "anomah_calls";
    private static final String ALLOWED_RELEASE_PREFIX = "https://github.com/mydatasarverorg-ux/Anomahchat/releases/";
    private BroadcastReceiver downloadCompleteReceiver = null;
    private long activeDownloadId = -1;
    private String activeExpectedSha256 = "";
    private PermissionRequest pendingWebPermissionRequest = null;
    private boolean gameLandscapeActive = false;
    private LanMultiplayerBridge lanBridge = null;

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

            // Restore last active app theme color so cold boot matches seamlessly with zero dark flash
            SharedPreferences themePrefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String savedBarHex = themePrefs.getString(KEY_LAST_BAR_BG_HEX, "#0f172a");
            boolean savedBarLight = themePrefs.getBoolean(KEY_LAST_BAR_IS_LIGHT, false);
            applySystemBarTheme(savedBarHex, savedBarLight, false);

            // Single clean source of truth for system-bar, cutout, and keyboard insets
            // (Capacitor 8 SystemBars insetsHandling is disabled so DecorView never double-pads the IME)
            final View decorRoot = window.getDecorView();
            final View contentRoot = findViewById(android.R.id.content);
            if (contentRoot != null) {
                ViewCompat.setOnApplyWindowInsetsListener(contentRoot, (v, windowInsets) -> {
                    // Belt-and-suspenders: ensure DecorView never applies a second keyboard padding
                    if (decorRoot != null && (decorRoot.getPaddingLeft() != 0
                            || decorRoot.getPaddingTop() != 0
                            || decorRoot.getPaddingRight() != 0
                            || decorRoot.getPaddingBottom() != 0)) {
                        decorRoot.setPadding(0, 0, 0, 0);
                    }

                    Insets bars = windowInsets.getInsets(
                            WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                    );
                    Insets ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
                    boolean imeVisible = windowInsets.isVisible(WindowInsetsCompat.Type.ime());
                    int bottomInset = imeVisible ? Math.max(bars.bottom, ime.bottom) : bars.bottom;

                    // Prevent double-shrinking if an OEM ROM also shrinks the window height via adjustResize
                    int decorH = decorRoot != null ? decorRoot.getHeight() : 0;
                    int contentH = v.getHeight();
                    if (decorH > 0 && contentH > 0) {
                        int alreadyShrunk = Math.max(0, decorH - contentH);
                        if (alreadyShrunk > bars.bottom) {
                            bottomInset = Math.max(bars.bottom, bottomInset - alreadyShrunk);
                        }
                    }

                    // Keep a guaranteed minimum visible viewport so the WebView can never collapse to blank
                    final int minContentPx = Math.round(180 * getResources().getDisplayMetrics().density);
                    int effectiveH = contentH > 0 ? contentH : decorH;
                    if (effectiveH > minContentPx + bars.top) {
                        int maxBottom = Math.max(bars.bottom, effectiveH - bars.top - minContentPx);
                        if (bottomInset > maxBottom) {
                            bottomInset = maxBottom;
                        }
                    }

                    v.setPadding(bars.left, bars.top, bars.right, bottomInset);

                    // Zero out consumed insets instead of returning WindowInsetsCompat.CONSUMED
                    // (returning CONSUMED stalls Chromium safe-area/IME recalculation: crbug/461332423)
                    return new WindowInsetsCompat.Builder(windowInsets)
                            .setInsets(
                                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout(),
                                    Insets.of(0, 0, 0, 0)
                            )
                            .setInsets(WindowInsetsCompat.Type.ime(), Insets.of(0, 0, 0, 0))
                            .build();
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
                        final android.app.Dialog authDialog = new android.app.Dialog(MainActivity.this, android.R.style.Theme_DeviceDefault_NoActionBar_Fullscreen);
                        final float density = getResources().getDisplayMetrics().density;
                        final int padSm = Math.round(12 * density);
                        final int padMd = Math.round(16 * density);
                        final boolean[] isPopupDestroyed = new boolean[]{false};
                        final String[] lastPopupUrl = new String[]{""};
                        final Handler uiHandler = new Handler(Looper.getMainLooper());

                        LinearLayout rootLayout = new LinearLayout(MainActivity.this);
                        rootLayout.setOrientation(LinearLayout.VERTICAL);
                        rootLayout.setBackgroundColor(Color.parseColor("#0f172a"));
                        rootLayout.setLayoutParams(new ViewGroup.LayoutParams(
                                ViewGroup.LayoutParams.MATCH_PARENT,
                                ViewGroup.LayoutParams.MATCH_PARENT
                        ));

                        // Header bar with title, status subtitle, and visible Close (X) button
                        LinearLayout headerBar = new LinearLayout(MainActivity.this);
                        headerBar.setOrientation(LinearLayout.HORIZONTAL);
                        headerBar.setGravity(Gravity.CENTER_VERTICAL);
                        headerBar.setBackgroundColor(Color.parseColor("#0f172a"));
                        headerBar.setPadding(padMd, padSm, padSm, padSm);
                        headerBar.setLayoutParams(new LinearLayout.LayoutParams(
                                ViewGroup.LayoutParams.MATCH_PARENT,
                                ViewGroup.LayoutParams.WRAP_CONTENT
                        ));

                        LinearLayout titleCol = new LinearLayout(MainActivity.this);
                        titleCol.setOrientation(LinearLayout.VERTICAL);
                        LinearLayout.LayoutParams titleColParams = new LinearLayout.LayoutParams(
                                0,
                                ViewGroup.LayoutParams.WRAP_CONTENT,
                                1f
                        );
                        titleCol.setLayoutParams(titleColParams);

                        final TextView titleText = new TextView(MainActivity.this);
                        titleText.setText("Google Sign-In");
                        titleText.setTextColor(Color.WHITE);
                        titleText.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
                        titleCol.addView(titleText);

                        final TextView subtitleText = new TextView(MainActivity.this);
                        subtitleText.setText("Connecting securely...");
                        subtitleText.setTextColor(Color.parseColor("#94a3b8"));
                        subtitleText.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
                        subtitleText.setSingleLine(true);
                        titleCol.addView(subtitleText);

                        headerBar.addView(titleCol);

                        final TextView closeBtn = new TextView(MainActivity.this);
                        closeBtn.setText("✕");
                        closeBtn.setTextColor(Color.WHITE);
                        closeBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
                        closeBtn.setGravity(Gravity.CENTER);
                        closeBtn.setPadding(padMd, padSm, padMd, padSm);
                        closeBtn.setContentDescription("Close sign-in window");
                        closeBtn.setOnClickListener(v -> {
                            try {
                                if (authDialog.isShowing()) authDialog.dismiss();
                            } catch (Exception ignored) {
                            }
                        });
                        headerBar.addView(closeBtn);
                        rootLayout.addView(headerBar);

                        // Horizontal loading progress bar
                        final ProgressBar progressBar = new ProgressBar(
                                MainActivity.this,
                                null,
                                android.R.attr.progressBarStyleHorizontal
                        );
                        progressBar.setMax(100);
                        progressBar.setProgress(10);
                        progressBar.setIndeterminate(false);
                        progressBar.setLayoutParams(new LinearLayout.LayoutParams(
                                ViewGroup.LayoutParams.MATCH_PARENT,
                                Math.round(3 * density)
                        ));
                        rootLayout.addView(progressBar);

                        // Content area holding authWebView + initial loading indicator + error overlay
                        FrameLayout contentFrame = new FrameLayout(MainActivity.this);
                        contentFrame.setBackgroundColor(Color.parseColor("#0f172a"));
                        contentFrame.setLayoutParams(new LinearLayout.LayoutParams(
                                ViewGroup.LayoutParams.MATCH_PARENT,
                                0,
                                1f
                        ));

                        final WebView authWebView = new WebView(MainActivity.this);
                        authWebView.setBackgroundColor(Color.WHITE);
                        authWebView.setLayoutParams(new FrameLayout.LayoutParams(
                                ViewGroup.LayoutParams.MATCH_PARENT,
                                ViewGroup.LayoutParams.MATCH_PARENT
                        ));

                        final LinearLayout loadingOverlay = new LinearLayout(MainActivity.this);
                        loadingOverlay.setOrientation(LinearLayout.VERTICAL);
                        loadingOverlay.setGravity(Gravity.CENTER);
                        loadingOverlay.setBackgroundColor(Color.parseColor("#0f172a"));
                        loadingOverlay.setLayoutParams(new FrameLayout.LayoutParams(
                                ViewGroup.LayoutParams.MATCH_PARENT,
                                ViewGroup.LayoutParams.MATCH_PARENT
                        ));
                        ProgressBar spinner = new ProgressBar(MainActivity.this);
                        loadingOverlay.addView(spinner);
                        final TextView loadingLabel = new TextView(MainActivity.this);
                        loadingLabel.setText("Loading Google Sign-In...");
                        loadingLabel.setTextColor(Color.parseColor("#e2e8f0"));
                        loadingLabel.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
                        loadingLabel.setPadding(padMd, padMd, padMd, 0);
                        loadingLabel.setGravity(Gravity.CENTER);
                        loadingOverlay.addView(loadingLabel);

                        final LinearLayout errorOverlay = new LinearLayout(MainActivity.this);
                        errorOverlay.setOrientation(LinearLayout.VERTICAL);
                        errorOverlay.setGravity(Gravity.CENTER);
                        errorOverlay.setVisibility(View.GONE);
                        errorOverlay.setBackgroundColor(Color.parseColor("#0f172a"));
                        errorOverlay.setPadding(padMd * 2, padMd, padMd * 2, padMd);
                        errorOverlay.setLayoutParams(new FrameLayout.LayoutParams(
                                ViewGroup.LayoutParams.MATCH_PARENT,
                                ViewGroup.LayoutParams.MATCH_PARENT
                        ));

                        final TextView errorTitle = new TextView(MainActivity.this);
                        errorTitle.setText("Could not load Google Sign-In");
                        errorTitle.setTextColor(Color.WHITE);
                        errorTitle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17);
                        errorTitle.setGravity(Gravity.CENTER);
                        errorOverlay.addView(errorTitle);

                        final TextView errorMessage = new TextView(MainActivity.this);
                        errorMessage.setText("Please check your internet connection and try again, or sign in with Email & Password.");
                        errorMessage.setTextColor(Color.parseColor("#cbd5e1"));
                        errorMessage.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
                        errorMessage.setGravity(Gravity.CENTER);
                        errorMessage.setPadding(0, padSm, 0, padMd);
                        errorOverlay.addView(errorMessage);

                        LinearLayout errorButtons = new LinearLayout(MainActivity.this);
                        errorButtons.setOrientation(LinearLayout.HORIZONTAL);
                        errorButtons.setGravity(Gravity.CENTER);

                        Button retryBtn = new Button(MainActivity.this);
                        retryBtn.setText("Retry");
                        retryBtn.setTextColor(Color.WHITE);
                        retryBtn.setBackgroundColor(Color.parseColor("#2563eb"));
                        retryBtn.setPadding(padMd, padSm, padMd, padSm);
                        retryBtn.setOnClickListener(v -> {
                            errorOverlay.setVisibility(View.GONE);
                            loadingOverlay.setVisibility(View.VISIBLE);
                            progressBar.setVisibility(View.VISIBLE);
                            subtitleText.setText("Retrying...");
                            if (lastPopupUrl[0] != null && !lastPopupUrl[0].isEmpty()) {
                                authWebView.loadUrl(lastPopupUrl[0]);
                            } else {
                                authWebView.reload();
                            }
                        });
                        errorButtons.addView(retryBtn);

                        View spacer = new View(MainActivity.this);
                        spacer.setLayoutParams(new LinearLayout.LayoutParams(padSm, 1));
                        errorButtons.addView(spacer);

                        Button cancelBtn = new Button(MainActivity.this);
                        cancelBtn.setText("Close");
                        cancelBtn.setTextColor(Color.parseColor("#e2e8f0"));
                        cancelBtn.setBackgroundColor(Color.parseColor("#334155"));
                        cancelBtn.setPadding(padMd, padSm, padMd, padSm);
                        cancelBtn.setOnClickListener(v -> {
                            try {
                                if (authDialog.isShowing()) authDialog.dismiss();
                            } catch (Exception ignored) {
                            }
                        });
                        errorButtons.addView(cancelBtn);
                        errorOverlay.addView(errorButtons);

                        contentFrame.addView(authWebView);
                        contentFrame.addView(loadingOverlay);
                        contentFrame.addView(errorOverlay);
                        rootLayout.addView(contentFrame);

                        final Runnable showPopupError = () -> {
                            loadingOverlay.setVisibility(View.GONE);
                            progressBar.setVisibility(View.GONE);
                            errorOverlay.setVisibility(View.VISIBLE);
                        };

                        // Safety timeout: never leave the user stuck on a blank screen silently if handler stalls
                        final Runnable slowLoadHint = () -> {
                            if (!isPopupDestroyed[0] && loadingOverlay.getVisibility() == View.VISIBLE) {
                                loadingLabel.setText("Still waiting for Google...\nYou can close (✕) and try Email & Password if it stays stuck.");
                                subtitleText.setText("Slow response");
                            }
                        };
                        uiHandler.postDelayed(slowLoadHint, 10000);

                        CookieManager authCookies = CookieManager.getInstance();
                        authCookies.setAcceptCookie(true);
                        authCookies.setAcceptThirdPartyCookies(authWebView, true);

                        WebSettings authSettings = authWebView.getSettings();
                        authSettings.setJavaScriptEnabled(true);
                        authSettings.setDomStorageEnabled(true);
                        authSettings.setDatabaseEnabled(true);
                        authSettings.setSupportMultipleWindows(true);
                        authSettings.setJavaScriptCanOpenWindowsAutomatically(true);
                        authSettings.setUserAgentString(standardChromeUA);

                        authWebView.setWebChromeClient(new WebChromeClient() {
                            @Override
                            public void onProgressChanged(WebView wv, int newProgress) {
                                runOnUiThread(() -> {
                                    if (isPopupDestroyed[0]) return;
                                    progressBar.setProgress(Math.max(5, Math.min(100, newProgress)));
                                    if (newProgress >= 100) {
                                        progressBar.setVisibility(View.GONE);
                                    } else {
                                        progressBar.setVisibility(View.VISIBLE);
                                    }
                                });
                            }

                            @Override
                            public boolean onCreateWindow(WebView subView, boolean subDialog, boolean subGesture, android.os.Message subResultMsg) {
                                // Keep 2FA/Passkey/account recovery sub-popups inside authWebView when possible
                                WebView tempView = new WebView(MainActivity.this);
                                tempView.setWebViewClient(new android.webkit.WebViewClient() {
                                    @Override
                                    public boolean shouldOverrideUrlLoading(WebView tv, WebResourceRequest subReq) {
                                        Uri u = subReq != null ? subReq.getUrl() : null;
                                        if (u != null && isAllowedOAuthPopupUrl(u)) {
                                            authWebView.loadUrl(u.toString());
                                        } else if (u != null && "https".equalsIgnoreCase(u.getScheme())) {
                                            try {
                                                Intent externalIntent = new Intent(Intent.ACTION_VIEW, u);
                                                externalIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                                                startActivity(externalIntent);
                                            } catch (Exception ignored) {
                                            }
                                        }
                                        tv.post(() -> {
                                            try {
                                                tv.stopLoading();
                                                tv.destroy();
                                            } catch (Exception ignored) {
                                            }
                                        });
                                        return true;
                                    }
                                });
                                WebView.WebViewTransport subTransport = (WebView.WebViewTransport) subResultMsg.obj;
                                subTransport.setWebView(tempView);
                                subResultMsg.sendToTarget();
                                return true;
                            }

                            @Override
                            public void onCloseWindow(WebView window) {
                                runOnUiThread(() -> {
                                    // Brief delay lets Firebase postMessage finish returning credentials to window.opener
                                    uiHandler.postDelayed(() -> {
                                        try {
                                            if (authDialog.isShowing()) {
                                                authDialog.dismiss();
                                            }
                                        } catch (Exception ignored) {
                                        }
                                    }, 350);
                                });
                            }
                        });

                        authWebView.setWebViewClient(new android.webkit.WebViewClient() {
                            @Override
                            public void onPageStarted(WebView wv, String url, android.graphics.Bitmap favicon) {
                                super.onPageStarted(wv, url, favicon);
                                if (url != null && !url.startsWith("about:")) {
                                    lastPopupUrl[0] = url;
                                }
                                runOnUiThread(() -> {
                                    if (isPopupDestroyed[0]) return;
                                    errorOverlay.setVisibility(View.GONE);
                                    progressBar.setVisibility(View.VISIBLE);
                                    try {
                                        Uri parsed = Uri.parse(url);
                                        if (parsed.getHost() != null) {
                                            subtitleText.setText(parsed.getHost());
                                        }
                                    } catch (Exception ignored) {
                                    }
                                });
                            }

                            @Override
                            public void onPageCommitVisible(WebView wv, String url) {
                                super.onPageCommitVisible(wv, url);
                                runOnUiThread(() -> {
                                    if (isPopupDestroyed[0]) return;
                                    if (url != null && !url.startsWith("about:")) {
                                        loadingOverlay.setVisibility(View.GONE);
                                    }
                                });
                            }

                            @Override
                            public boolean shouldOverrideUrlLoading(WebView wv, WebResourceRequest request) {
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
                                                wv.loadUrl(decoded);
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
                            public void onPageFinished(WebView wv, String url) {
                                super.onPageFinished(wv, url);
                                try {
                                    CookieManager.getInstance().flush();
                                } catch (Exception ignored) {
                                }
                                runOnUiThread(() -> {
                                    if (isPopupDestroyed[0]) return;
                                    if (url != null && !url.startsWith("about:")) {
                                        loadingOverlay.setVisibility(View.GONE);
                                        progressBar.setVisibility(View.GONE);
                                    }
                                });
                            }

                            @Override
                            public void onReceivedError(WebView wv, WebResourceRequest request, WebResourceError error) {
                                super.onReceivedError(wv, request, error);
                                if (request == null || !request.isForMainFrame()) return;
                                final String desc = (error != null && error.getDescription() != null)
                                        ? error.getDescription().toString()
                                        : "Network error while contacting Google.";
                                runOnUiThread(() -> {
                                    if (isPopupDestroyed[0]) return;
                                    subtitleText.setText("Connection error");
                                    errorTitle.setText("Google Sign-In failed to load");
                                    errorMessage.setText(desc + "\n\nCheck your internet connection or use Email & Password.");
                                    showPopupError.run();
                                });
                            }

                            @Override
                            public void onReceivedHttpError(WebView wv, WebResourceRequest request, WebResourceResponse errorResponse) {
                                super.onReceivedHttpError(wv, request, errorResponse);
                                if (request == null || !request.isForMainFrame() || errorResponse == null) return;
                                final int code = errorResponse.getStatusCode();
                                if (code < 400) return;
                                runOnUiThread(() -> {
                                    if (isPopupDestroyed[0]) return;
                                    subtitleText.setText("HTTP " + code);
                                    errorTitle.setText("Google Sign-In error (HTTP " + code + ")");
                                    errorMessage.setText(
                                            code == 403
                                                    ? "Google blocked this sign-in window (403). Please try Email & Password login."
                                                    : "Server returned HTTP " + code + ". Please retry or use Email & Password login."
                                    );
                                    showPopupError.run();
                                });
                            }

                            @Override
                            public void onReceivedSslError(WebView wv, SslErrorHandler handler, SslError error) {
                                if (handler != null) {
                                    handler.cancel();
                                }
                                runOnUiThread(() -> {
                                    if (isPopupDestroyed[0]) return;
                                    subtitleText.setText("SSL error");
                                    errorTitle.setText("Secure connection failed");
                                    errorMessage.setText("SSL certificate check failed. Please verify your phone date & time or try another network.");
                                    showPopupError.run();
                                });
                            }
                        });

                        authDialog.setOnDismissListener(d -> {
                            isPopupDestroyed[0] = true;
                            uiHandler.removeCallbacks(slowLoadHint);
                            try {
                                CookieManager.getInstance().flush();
                            } catch (Exception ignored) {
                            }
                            // Delay teardown slightly so any in-flight Firebase postMessage finishes cleanly
                            uiHandler.postDelayed(() -> {
                                try {
                                    authWebView.stopLoading();
                                    authWebView.loadUrl("about:blank");
                                    authWebView.destroy();
                                } catch (Exception ignored) {
                                }
                            }, 600);
                        });

                        authDialog.setContentView(rootLayout);
                        Window dialogWindow = authDialog.getWindow();
                        if (dialogWindow != null) {
                            WindowCompat.setDecorFitsSystemWindows(dialogWindow, true);
                            dialogWindow.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
                        }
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
                webView.addJavascriptInterface(new AndroidThemeInterface(), "AndroidTheme");
                webView.addJavascriptInterface(new AndroidDisplayInterface(), "AndroidDisplay");
                lanBridge = new LanMultiplayerBridge(MainActivity.this, webView);
                webView.addJavascriptInterface(lanBridge, "AnomahLanBridge");
            }
            handleNotificationIntent(getIntent());
            handleDeepLinkIntent(getIntent());
        } catch (Exception e) {
            e.printStackTrace();
        }
    }

    private void applySystemBarTheme(String hexColor, boolean isLight, boolean persist) {
        String safeHex = (hexColor != null && hexColor.trim().matches("^#[0-9a-fA-F]{6}$"))
                ? hexColor.trim().toLowerCase()
                : "#0f172a";
        int parsedColor;
        try {
            parsedColor = Color.parseColor(safeHex);
        } catch (Exception e) {
            safeHex = "#0f172a";
            parsedColor = Color.parseColor(safeHex);
        }

        Window window = getWindow();
        if (window != null) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
                window.clearFlags(WindowManager.LayoutParams.FLAG_TRANSLUCENT_STATUS);
                window.clearFlags(WindowManager.LayoutParams.FLAG_TRANSLUCENT_NAVIGATION);
                window.setStatusBarColor(Color.TRANSPARENT);
                window.setNavigationBarColor(Color.TRANSPARENT);
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                try {
                    window.setNavigationBarContrastEnforced(false);
                    window.setStatusBarContrastEnforced(false);
                } catch (Exception ignored) {
                }
            }
            View decorView = window.getDecorView();
            if (decorView != null) {
                decorView.setBackgroundColor(parsedColor);
            }
            WindowInsetsControllerCompat insetsController = WindowCompat.getInsetsController(window, window.getDecorView());
            if (insetsController != null) {
                insetsController.setAppearanceLightStatusBars(isLight);
                insetsController.setAppearanceLightNavigationBars(isLight);
            }
        }

        View contentRoot = findViewById(android.R.id.content);
        if (contentRoot != null) {
            contentRoot.setBackgroundColor(parsedColor);
        }

        try {
            WebView webView = getBridge() != null ? getBridge().getWebView() : null;
            if (webView != null) {
                webView.setBackgroundColor(parsedColor);
            }
        } catch (Exception ignored) {
        }

        if (persist) {
            try {
                getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                        .edit()
                        .putString(KEY_LAST_BAR_BG_HEX, safeHex)
                        .putBoolean(KEY_LAST_BAR_IS_LIGHT, isLight)
                        .apply();
            } catch (Exception ignored) {
            }
        }
    }

    private class AndroidThemeInterface {
        @android.webkit.JavascriptInterface
        public void setSystemBarTheme(final String hexColor, final boolean isLight) {
            runOnUiThread(() -> applySystemBarTheme(hexColor, isLight, true));
        }
    }

    private void applyGameLandscapeMode(final boolean landscape) {
        gameLandscapeActive = landscape;
        try {
            if (landscape) {
                setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
            } else {
                setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
            }
            Window window = getWindow();
            if (window != null) {
                if (landscape) {
                    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                } else {
                    window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                }
                WindowInsetsControllerCompat insetsController =
                        WindowCompat.getInsetsController(window, window.getDecorView());
                if (insetsController != null) {
                    insetsController.setSystemBarsBehavior(
                            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                    );
                    if (landscape) {
                        insetsController.hide(WindowInsetsCompat.Type.systemBars());
                    } else {
                        insetsController.show(WindowInsetsCompat.Type.systemBars());
                    }
                }
            }
        } catch (Exception e) {
            e.printStackTrace();
        }
    }

    private class AndroidDisplayInterface {
        @android.webkit.JavascriptInterface
        public boolean isAvailable() {
            return true;
        }

        @android.webkit.JavascriptInterface
        public void setGameLandscape(final boolean landscape) {
            runOnUiThread(() -> applyGameLandscapeMode(landscape));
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
        if (gameLandscapeActive) {
            try {
                setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
                gameLandscapeActive = false;
            } catch (Exception ignored) {
            }
        }
        if (lanBridge != null) {
            try {
                lanBridge.cleanup();
            } catch (Exception ignored) {
            }
            lanBridge = null;
        }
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
