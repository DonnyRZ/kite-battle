package id.my.kitebattle.game;

import android.annotation.SuppressLint;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.credentials.exceptions.NoCredentialException;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;

import org.json.JSONObject;

import java.util.Collections;
import java.util.HashMap;
import java.util.Map;

public final class MainActivity extends ComponentActivity {
    private static final String CHANNEL = "KiteSignIn";
    private static final String BOOTSTRAP = """
        if (window === window.top && location.pathname === '/index.html') {
          Object.defineProperty(window, 'KiteAndroid', {
            value: Object.freeze({
              signIn: () => window.KiteSignIn.postMessage('google'),
              exit: () => window.KiteSignIn.postMessage('exit')
            })
          });
        }
        """;
    private static final String CSP =
            "default-src 'none'; base-uri 'none'; object-src 'none'; frame-src 'none'; " +
            "frame-ancestors 'none'; form-action 'none'; script-src 'self'; " +
            "style-src 'self' 'unsafe-inline'; font-src 'self' data:; " +
            "img-src 'self' data: blob:; media-src 'self' blob: data:; " +
            "connect-src 'self' https://kite-battle.my.id/api/ wss://kite-battle.my.id/ws";
    private WebView web;
    private CancellationSignal activeLogin;
    private String pendingInvite;
    private boolean ready;

    @Override protected void onCreate(Bundle savedState) {
        super.onCreate(savedState);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(6, 39, 92));
        ViewCompat.setOnApplyWindowInsetsListener(root, (view, insets) -> {
            Insets pad = insets.getInsets(WindowInsetsCompat.Type.systemBars()
                    | WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.ime());
            view.setPadding(pad.left, pad.top, pad.right, pad.bottom);
            return WindowInsetsCompat.CONSUMED;
        });
        setContentView(root);
        web = new WebView(this);
        root.addView(web);
        configureWebView();
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() {
                // A missing or still-loading JS handler must never terminate a duel.
                if (!ready || web == null) return;
                web.evaluateJavascript(
                    "window.dispatchEvent(new Event('kite:back',{cancelable:true}))", null);
            }
        });
        String code = savedState == null ? codeFrom(getIntent()) : null;
        web.loadUrl(GameLinks.HOME + (code == null ? "" : "?join=" + code));
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void configureWebView() {
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setGeolocationEnabled(false);
        web.setBackgroundColor(Color.rgb(7, 95, 173));
        WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .setDomain("localhost")
                .addPathHandler("/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !request.isForMainFrame() || !GameLinks.document(request.getUrl().toString());
            }

            @Override public WebResourceResponse shouldInterceptRequest(
                    WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (!GameLinks.accepts(uri.toString(), request.isForMainFrame())) {
                    return denied();
                }
                if (!"localhost".equals(uri.getHost())) return null; // Game API over HTTPS.
                if (!"GET".equals(request.getMethod())) return denied();
                WebResourceResponse response = loader.shouldInterceptRequest(uri);
                if (response == null || response.getData() == null) return denied();
                String path = uri.getPath();
                if (path != null && (path.endsWith(".js") || path.endsWith(".mjs"))) {
                    response.setMimeType("text/javascript");
                }
                Map<String,String> headers = new HashMap<>();
                headers.put("Content-Security-Policy", CSP);
                headers.put("X-Content-Type-Options", "nosniff");
                headers.put("Referrer-Policy", "no-referrer");
                headers.put("Cache-Control", "no-store");
                response.setResponseHeaders(headers);
                return response;
            }

            @Override public void onPageStarted(WebView view, String url, Bitmap favicon) {
                ready = false;
                cancelLogin();
            }

            @Override public void onPageFinished(WebView view, String url) {
                ready = GameLinks.document(url);
                deliverPendingInvite();
            }
        });
        // No addJavascriptInterface fallback. An old WebView may still run the offline game.
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(web, CHANNEL, Collections.singleton(GameLinks.ORIGIN),
                    (view, message, origin, main, reply) -> {
                        if (main && GameLinks.ORIGIN.equals(origin.toString())
                                && GameLinks.document(view.getUrl())
                                && message.getType() == WebMessageCompat.TYPE_STRING) {
                            if ("google".equals(message.getData())) signIn();
                            else if ("exit".equals(message.getData()) && ready) finish();
                        }
                    });
            if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
                WebViewCompat.addDocumentStartJavaScript(web, BOOTSTRAP, Collections.singleton(GameLinks.ORIGIN));
            }
        }
    }

    private static WebResourceResponse denied() {
        return new WebResourceResponse("text/plain", "UTF-8", 403, "Forbidden",
                Collections.emptyMap(), null);
    }

    private static String codeFrom(Intent intent) {
        return Intent.ACTION_VIEW.equals(intent.getAction()) ? GameLinks.invite(intent.getDataString()) : null;
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        String code = codeFrom(intent);
        if (code != null) {
            pendingInvite = code;
            deliverPendingInvite();
        }
    }

    private void deliverPendingInvite() {
        if (ready && pendingInvite != null && web != null) {
            send("kite:join", "code", pendingInvite);
            pendingInvite = null;
        }
    }

    private void send(String event, String key, String value) {
        if (web == null || !GameLinks.document(web.getUrl())) return;
        web.evaluateJavascript("window.dispatchEvent(new CustomEvent(" + JSONObject.quote(event)
                + ",{detail:{" + JSONObject.quote(key) + ":" + JSONObject.quote(value) + "}}))", null);
    }

    private void signIn() {
        if (activeLogin != null) { send("kite:google", "error", "busy"); return; }
        if (BuildConfig.GOOGLE_WEB_CLIENT_ID.isEmpty()) {
            send("kite:google", "error", "configuration");
            return;
        }
        CancellationSignal signal = new CancellationSignal();
        activeLogin = signal;
        try {
            GetSignInWithGoogleOption option = new GetSignInWithGoogleOption.Builder(
                    BuildConfig.GOOGLE_WEB_CLIENT_ID).build();
            GetCredentialRequest request = new GetCredentialRequest.Builder()
                    .addCredentialOption(option).build();
            CredentialManager.create(this).getCredentialAsync(this, request, signal,
                    ContextCompat.getMainExecutor(this),
                    new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                        @Override public void onResult(GetCredentialResponse result) {
                            if (signal != activeLogin) return;
                            activeLogin = null;
                            Credential credential = result.getCredential();
                            try {
                                if (GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
                                        .equals(credential.getType())) {
                                    String token = GoogleIdTokenCredential.createFrom(
                                            credential.getData()).getIdToken();
                                    send("kite:google", "idToken", token);
                                    return;
                                }
                            } catch (Exception ignored) {
                                // Never log credential contents.
                            }
                            send("kite:google", "error", "failed");
                        }

                        @Override public void onError(GetCredentialException error) {
                            if (signal != activeLogin) return;
                            activeLogin = null;
                            String code = error instanceof GetCredentialCancellationException ? "cancelled"
                                    : error instanceof NoCredentialException ? "unavailable" : "failed";
                            send("kite:google", "error", code);
                        }
                    });
        } catch (RuntimeException unavailable) {
            activeLogin = null;
            send("kite:google", "error", "unavailable");
        }
    }

    private void cancelLogin() {
        CancellationSignal old = activeLogin;
        activeLogin = null;
        if (old != null) old.cancel();
    }

    @Override protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
    }

    @Override protected void onPause() {
        if (web != null) web.onPause();
        super.onPause();
    }

    @Override protected void onDestroy() {
        cancelLogin();
        if (web != null) {
            ((FrameLayout) web.getParent()).removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
