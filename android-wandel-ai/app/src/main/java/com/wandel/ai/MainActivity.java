package com.wandel.ai;

import android.app.Activity;
import android.app.AlertDialog;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.inputmethod.InputMethodManager;
import android.content.Context;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

public final class MainActivity extends Activity {
    private static final String PREFERENCES = "wandel_ai";
    private static final String SERVER_URL = "server_url";
    private WebView webView;
    private TextView currentServer;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(Color.rgb(24, 37, 31));
        getWindow().setNavigationBarColor(Color.rgb(24, 37, 31));

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.rgb(252, 253, 251));

        LinearLayout toolbar = new LinearLayout(this);
        toolbar.setGravity(Gravity.CENTER_VERTICAL);
        toolbar.setPadding(dp(16), dp(8), dp(12), dp(8));
        toolbar.setBackgroundColor(Color.rgb(24, 37, 31));

        TextView title = new TextView(this);
        title.setText("WANDEL AI");
        title.setTextColor(Color.WHITE);
        title.setTextSize(16);
        title.setTypeface(null, 1);
        toolbar.addView(title, new LinearLayout.LayoutParams(0, dp(40), 1));

        Button serverButton = new Button(this);
        serverButton.setText("URL WANDEL");
        serverButton.setTextSize(12);
        serverButton.setOnClickListener(view -> showServerDialog());
        toolbar.addView(serverButton);
        root.addView(toolbar);

        currentServer = new TextView(this);
        currentServer.setGravity(Gravity.CENTER_VERTICAL);
        currentServer.setPadding(dp(16), 0, dp(16), 0);
        currentServer.setTextColor(Color.rgb(94, 111, 99));
        currentServer.setTextSize(11);
        root.addView(currentServer, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, dp(32)));

        webView = new WebView(this);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        webView.setWebViewClient(new WebViewClient());
        webView.setWebChromeClient(new WebChromeClient());
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        root.addView(webView, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1));
        setContentView(root);

        String savedUrl = getPreferences().getString(SERVER_URL, "");
        if (isValidServerUrl(savedUrl)) {
            loadServer(savedUrl);
        } else {
            showServerDialog();
        }
    }

    private void showServerDialog() {
        EditText input = new EditText(this);
        input.setSingleLine(true);
        input.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_VARIATION_URI);
        input.setHint("https://tu-app-wandel.vercel.app");
        input.setText(getPreferences().getString(SERVER_URL, ""));

        new AlertDialog.Builder(this)
                .setTitle("Conectar con WANDEL AI")
                .setMessage("Pega la URL HTTPS pública de tu aplicación WANDEL AI desplegada (por ejemplo, https://tu-app-wandel.vercel.app). No uses aquí la URL de Supabase ni la de un servidor MCP. MCP es opcional y se configura dentro de WANDEL AI.")
                .setView(input)
                .setNegativeButton("Cancelar", (dialog, which) -> {
                    if (webView.getUrl() == null) finish();
                })
                .setPositiveButton("Conectar", (dialog, which) -> {
                    String url = input.getText().toString().trim();
                    if (!isValidServerUrl(url)) {
                        Toast.makeText(this, "Introduce la URL HTTPS pública de WANDEL AI, no una URL de MCP o Supabase.", Toast.LENGTH_LONG).show();
                        webView.post(this::showServerDialog);
                        return;
                    }
                    ((InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE))
                            .hideSoftInputFromWindow(input.getWindowToken(), 0);
                    getPreferences().edit().putString(SERVER_URL, url.replaceAll("/+$", "")).apply();
                    loadServer(url);
                })
                .setCancelable(false)
                .show();
    }

    private void loadServer(String url) {
        String normalized = url.replaceAll("/+$", "");
        currentServer.setText(normalized);
        webView.loadUrl(normalized);
    }

    private boolean isValidServerUrl(String value) {
        if (value == null || value.isEmpty()) return false;
        Uri uri = Uri.parse(value);
        return "https".equalsIgnoreCase(uri.getScheme())
                && uri.getHost() != null
                && uri.getUserInfo() == null
                && uri.getQuery() == null
                && uri.getFragment() == null;
    }

    private android.content.SharedPreferences getPreferences() {
        return getSharedPreferences(PREFERENCES, MODE_PRIVATE);
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
