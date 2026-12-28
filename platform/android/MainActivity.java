package com.hearthside.pixel;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

// One bundled game, a stable local origin for IndexedDB, and two user-driven system file pickers.
// No network or broad storage permissions. No untrusted page can navigate into the bridge.
public final class MainActivity extends Activity {
    private static final String ORIGIN = "https://appassets.androidplatform.net/";
    private static final int EXPORT = 10, IMPORT = 11;
    private WebView game;
    private String pending;
    private ValueCallback<Uri[]> chooser;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xffffedc5);
        if (Build.VERSION.SDK_INT >= 35) {
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                android.graphics.Insets edges = insets.getInsets(WindowInsets.Type.systemBars()
                    | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(edges.left, edges.top, edges.right, edges.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        game = new WebView(this);
        game.setBackgroundColor(0xffffedc5);
        root.addView(game);
        setContentView(root);
        WebSettings settings = game.getSettings();
        settings.setAllowFileAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setSupportMultipleWindows(false);
        game.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                String scheme = r.getUrl().getScheme();
                if ("data".equals(scheme) || "blob".equals(scheme)) return null;
                if (r.isForMainFrame() && ORIGIN.equals(r.getUrl().toString())) {
                    try {
                        // Stream the bundle, avoiding a multi-megabyte data URL on older WebViews.
                        return new WebResourceResponse("text/html", "UTF-8", getAssets().open("index.html"));
                    } catch (IOException e) {
                        runOnUiThread(() -> Toast.makeText(MainActivity.this, "Could not read the game.", Toast.LENGTH_LONG).show());
                    }
                }
                return new WebResourceResponse("text/plain", "UTF-8", new ByteArrayInputStream(new byte[0]));
            }
            @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                if (view == game) game = null;
                root.removeView(view);
                view.destroy();
                new android.app.AlertDialog.Builder(MainActivity.this)
                    .setTitle("Hearthside Life")
                    .setMessage("The game stopped. Reopen it to load your latest save. If this keeps happening, update Android System WebView.")
                    .setPositiveButton("Reopen", (dialog, button) -> recreate())
                    .setNegativeButton("Close", (dialog, button) -> finish())
                    .setCancelable(false).show();
                return true;
            }
        });
        game.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> result,
                                                        FileChooserParams params) {
                if (chooser != null || pending != null) { result.onReceiveValue(null); return true; }
                chooser = result;
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE);
                // Some Android providers treat .json as text/plain or binary. The game validates the content.
                i.setType("*/*");
                try { startActivityForResult(i, IMPORT); }
                catch (RuntimeException e) { chooser = null; result.onReceiveValue(null); }
                return true;
            }
        });
        game.addJavascriptInterface(new GameFiles(), "HearthsideAndroid");
        game.loadUrl(ORIGIN);
    }

    private final class GameFiles {
        @JavascriptInterface public void save(String name, String json) {
            runOnUiThread(() -> {
                if (json == null || json.length() > 25 * 1024 * 1024 || pending != null || chooser != null) {
                    result("error"); return;
                }
                pending = json;
                String file = name == null ? "Hearthside.json" : name.replaceAll("[^\\p{L}\\p{N}_. -]", "_");
                if (!file.endsWith(".json") || file.length() > 160) file = "Hearthside.json";
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("application/json").putExtra(Intent.EXTRA_TITLE, file);
                try { startActivityForResult(i, EXPORT); }
                catch (RuntimeException e) { pending = null; result("error"); }
            });
        }
    }

    private void result(String status) {
        if (game != null) game.evaluateJavascript("window.hearthsideSaved?.('" + status + "')", null);
    }

    @Override protected void onActivityResult(int request, int code, Intent data) {
        super.onActivityResult(request, code, data);
        Uri uri = code == RESULT_OK && data != null ? data.getData() : null;
        final Uri doc = uri != null && "content".equals(uri.getScheme()) ? uri : null;
        if (request == IMPORT && chooser != null) {
            ValueCallback<Uri[]> callback = chooser;
            chooser = null;
            callback.onReceiveValue(doc == null ? null : new Uri[] { doc });
        } else if (request == EXPORT && pending != null) {
            final String content = pending;
            pending = null;
            if (doc == null) { result("cancel"); return; }
            new Thread(() -> {
                try (OutputStream out = getContentResolver().openOutputStream(doc, "wt")) {
                    if (out == null) throw new IOException("Missing document");
                    out.write(content.getBytes(StandardCharsets.UTF_8));
                } catch (IOException | RuntimeException e) {
                    runOnUiThread(() -> result("error")); return;
                }
                runOnUiThread(() -> result("saved"));
            }).start();
        }
    }

    @Override public void onBackPressed() {
        if (game == null) { finish(); return; }
        game.evaluateJavascript("(()=>{if(!document.querySelector('.modal')&&window.hearthside?.game.mode()==='menu')return true;"
            + "document.activeElement?.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',bubbles:true,cancelable:true}));return false})()",
            value -> { if ("true".equals(value)) moveTaskToBack(true); });
    }
    @Override protected void onPause() {
        if (game != null) { game.evaluateJavascript("window.hearthside?.core.autosave()", null); game.onPause(); }
        super.onPause();
    }
    @Override protected void onResume() { super.onResume(); if (game != null) game.onResume(); }
    @Override protected void onDestroy() {
        if (chooser != null) chooser.onReceiveValue(null);
        if (game != null) { game.removeJavascriptInterface("HearthsideAndroid"); game.destroy(); game = null; }
        super.onDestroy();
    }
}
