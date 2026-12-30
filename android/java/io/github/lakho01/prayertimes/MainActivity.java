package io.github.lakho01.prayertimes;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Collections;

/** The settings screen: a copy of the web page that is inside the app. The app has no internet access. */
public final class MainActivity extends Activity {
    private static final String HOME = "https://prayer-times.invalid/";
    private WebView web;
    private ValueCallback<Uri[]> picking;

    /** What the page can call, as window.AndroidWidget. Only the app's own page is ever loaded. */
    private final class Bridge {
        @JavascriptInterface public void save(String setup) {
            try { new Times(setup, java.time.ZoneId.systemDefault()); } catch (Exception e) { return; }
            getSharedPreferences("widget", MODE_PRIVATE).edit().putString("setup", setup).commit();
            PrayerWidget.refresh(getApplicationContext());
        }
        @JavascriptInterface public boolean add() {
            AppWidgetManager manager = getSystemService(AppWidgetManager.class);
            return manager.isRequestPinAppWidgetSupported() && manager.requestPinAppWidget(new ComponentName(MainActivity.this, PrayerWidget.class), null, null);
        }
    }

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.addJavascriptInterface(new Bridge(), "AndroidWidget");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) { return asset(request.getUrl()); }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (request.getUrl().toString().startsWith(HOME)) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, request.getUrl())); } catch (Exception e) { /* no browser */ }
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (picking != null) picking.onReceiveValue(null);
                picking = callback;
                try { startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/pdf"), 1); } catch (Exception e) { picking = null; return false; }
                return true;
            }
        });
        View frame = new android.widget.FrameLayout(this);
        ((android.widget.FrameLayout) frame).addView(web);
        frame.setBackgroundColor(getColor(R.color.header));
        frame.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override public WindowInsets onApplyWindowInsets(View v, WindowInsets in) {
                if (Build.VERSION.SDK_INT >= 30) {
                    android.graphics.Insets i = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                    v.setPadding(i.left, i.top, i.right, i.bottom); return WindowInsets.CONSUMED;
                }
                v.setPadding(in.getSystemWindowInsetLeft(), in.getSystemWindowInsetTop(), in.getSystemWindowInsetRight(), in.getSystemWindowInsetBottom());
                return in.consumeSystemWindowInsets();
            }
        });
        setContentView(frame);
        web.loadUrl(HOME + "index.html");
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        if (picking == null) return;
        picking.onReceiveValue(result == RESULT_OK && data != null && data.getData() != null ? new Uri[] {data.getData()} : null);
        picking = null;
    }
    @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }

    /** A file of the page. Anything else gets an empty 404, so nothing is looked for on the internet. */
    private WebResourceResponse asset(Uri url) {
        String path = url.getPath() == null ? "" : url.getPath().substring(1);
        if (url.toString().startsWith(HOME)) try {
            String type = path.endsWith(".html") ? "text/html" : path.endsWith(".js") ? "text/javascript" : path.endsWith(".json") ? "application/json" : path.endsWith(".png") ? "image/png" : path.endsWith(".woff2") ? "font/woff2" : "application/octet-stream";
            return new WebResourceResponse(type, type.startsWith("text") || type.endsWith("json") ? "utf-8" : null, getAssets().open("page/" + path));
        } catch (IOException e) { /* below */ }
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", Collections.<String, String>emptyMap(), new ByteArrayInputStream(new byte[0]));
    }
}
