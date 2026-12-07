package dev.mlteam.baekseokcampus;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.webkit.GeolocationPermissions;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Collections;
import java.util.Locale;

public final class CampusActivity extends Activity {
    private static final int LOCATION_REQUEST = 1;
    private final Uri origin = Uri.parse(BuildConfig.APP_ORIGIN);
    private FrameLayout root;
    private WebView dashboard;
    private GeolocationPermissions.Callback permissionReply;
    private String permissionOrigin;

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        root = new FrameLayout(this);
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            v.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets;
        });
        setContentView(root);
        if (BuildConfig.OFFLINE) openDashboard();
        else connect();
    }

    private void connect() {
        showConnectionStatus("캠퍼스 서버에 연결하고 있어요.", false);
        new Thread(() -> {
            boolean ready = false;
            HttpURLConnection request = null;
            try {
                request = (HttpURLConnection) new URL(origin + "/health").openConnection();
                request.setConnectTimeout(5000);
                request.setReadTimeout(5000);
                request.setInstanceFollowRedirects(false);
                ready = request.getResponseCode() == 200;
            } catch (IOException ignored) {
                // The retry button repeats this check after the connection is restored.
            } finally {
                if (request != null) request.disconnect();
            }
            final boolean connected = ready;
            runOnUiThread(() -> {
                if (isFinishing() || isDestroyed()) return;
                if (connected) openDashboard();
                else showConnectionStatus("localhost".equals(origin.getHost())
                        ? "PC 서버와 USB 연결을 확인해 주세요. PC에서 adb reverse tcp:5000 tcp:5000 설정이 필요해요."
                        : "서버에 연결할 수 없어요. 네트워크 연결을 확인해 주세요.", true);
            });
        }, "campus-health").start();
    }

    private void showConnectionStatus(String message, boolean retry) {
        LinearLayout panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setGravity(Gravity.CENTER);
        int space = (int) (24 * getResources().getDisplayMetrics().density);
        panel.setPadding(space, space, space, space);
        TextView text = new TextView(this);
        text.setText(message);
        text.setGravity(Gravity.CENTER);
        panel.addView(text);
        if (retry) {
            Button button = new Button(this);
            button.setText("다시 연결");
            button.setOnClickListener(view -> connect());
            panel.addView(button);
        }
        root.removeAllViews();
        root.addView(panel);
    }

    private boolean sameOrigin(Uri url) {
        return origin.getScheme().equals(url.getScheme()) && origin.getAuthority().equals(url.getAuthority());
    }

    /** 웹 index.html과 동일한 CDN(폰트·Tailwind·아이콘) 허용 — 디자인 토씨 하나 안 틀리게 */
    private static boolean isDesignCdn(Uri url) {
        if (!"https".equals(url.getScheme())) return false;
        String host = url.getHost();
        if (host == null) return false;
        host = host.toLowerCase(Locale.ROOT);
        return host.equals("fonts.googleapis.com")
                || host.equals("fonts.gstatic.com")
                || host.equals("cdn.jsdelivr.net")
                || host.equals("cdn.tailwindcss.com")
                || host.equals("code.iconify.design")
                || host.endsWith(".googleusercontent.com");
    }

    private WebResourceResponse asset(String file, String mime) {
        try {
            InputStream stream = getAssets().open(file);
            return new WebResourceResponse(mime, "UTF-8", 200, "OK",
                    Collections.singletonMap("Cache-Control", "no-cache"), stream);
        } catch (IOException missing) {
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null, null);
        }
    }

    private static String mimeFor(String path) {
        String lower = path.toLowerCase(Locale.ROOT);
        if (lower.endsWith(".js")) return "application/javascript";
        if (lower.endsWith(".css")) return "text/css";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".webp")) return "image/webp";
        if (lower.endsWith(".woff")) return "font/woff";
        if (lower.endsWith(".woff2")) return "font/woff2";
        if (lower.endsWith(".json")) return "application/json";
        return "application/octet-stream";
    }

    private void openDashboard() {
        dashboard = new WebView(this);
        dashboard.getSettings().setJavaScriptEnabled(true);
        dashboard.getSettings().setDomStorageEnabled(true);
        dashboard.getSettings().setGeolocationEnabled(true);
        dashboard.getSettings().setAllowFileAccess(false);
        dashboard.getSettings().setAllowContentAccess(false);
        dashboard.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (!sameOrigin(url)) {
                    if (isDesignCdn(url)) return null;
                    return BuildConfig.OFFLINE
                            ? new WebResourceResponse("text/plain", "UTF-8", 403, "Forbidden", null, null)
                            : null;
                }
                String path = url.getPath();
                if (path == null) return null;
                if (!BuildConfig.OFFLINE && path.startsWith("/api/")) return null;
                if (isAppPath(path)) return asset("index.html", "text/html");
                if (path.equals("/favicon.svg") || path.startsWith("/assets/"))
                    return asset(path.substring(1), mimeFor(path));
                return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null, null);
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (sameOrigin(url) && isAppPath(url.getPath())) return false;
                if (isDesignCdn(url)) return false;
                if (request.isForMainFrame() && request.hasGesture() && "https".equals(url.getScheme())) {
                    Intent open = new Intent(Intent.ACTION_VIEW, url);
                    if (open.resolveActivity(getPackageManager()) != null) startActivity(open);
                }
                return true;
            }
        });
        dashboard.setWebChromeClient(new WebChromeClient() {
            @Override public void onGeolocationPermissionsShowPrompt(String site, GeolocationPermissions.Callback reply) {
                if (!sameOrigin(Uri.parse(site)) || hasLocationPermission()) {
                    reply.invoke(site, sameOrigin(Uri.parse(site)) && hasLocationPermission(), false);
                    return;
                }
                permissionReply = reply;
                permissionOrigin = site;
                requestPermissions(new String[]{Manifest.permission.ACCESS_COARSE_LOCATION,
                        Manifest.permission.ACCESS_FINE_LOCATION}, LOCATION_REQUEST);
            }
        });
        root.removeAllViews();
        root.addView(dashboard);
        dashboard.loadUrl(origin + "/");
    }

    private static boolean isAppPath(String path) {
        if (path == null) return false;
        return path.equals("/")
                || path.equals("/home")
                || path.equals("/dashboard")
                || path.equals("/schedule")
                || path.startsWith("/schedule/")
                || path.equals("/ml")
                || path.startsWith("/ml/");
    }

    private boolean hasLocationPermission() {
        return checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
                || checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code == LOCATION_REQUEST && permissionReply != null) {
            permissionReply.invoke(permissionOrigin, hasLocationPermission(), false);
            permissionReply = null;
        }
    }

    @Override protected void onPause() {
        if (dashboard != null) dashboard.onPause();
        super.onPause();
    }
    @Override protected void onResume() {
        super.onResume();
        if (dashboard != null) dashboard.onResume();
    }
    @Override protected void onDestroy() {
        if (dashboard != null) {
            root.removeView(dashboard);
            dashboard.destroy();
        }
        super.onDestroy();
    }
}
