package com.webqa.automator;

import android.app.Activity;
import android.app.AlertDialog;
import android.graphics.Color;
import android.os.Bundle;
import android.text.InputType;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONException;
import org.json.JSONObject;

import java.net.URI;

/** A small, local-first WebView QA starter. Interactions require a visible exact-label match
 * and explicit confirmation. The app never submits forms automatically. */
public final class MainActivity extends Activity {
    private EditText urlInput, targetInput;
    private TextView status, log;
    private WebView web;
    private Button inspectButton;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        buildUi();
        configureWebView();
        appendLog("Ready. Enter a website you are authorized to test.");
    }

    private void buildUi() {
        int pad = dp(16);
        LinearLayout root = new LinearLayout(this); root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(pad, pad, pad, pad); root.setBackgroundColor(Color.rgb(247,248,250));
        TextView title = new TextView(this); title.setText("WebQA"); title.setTextSize(24); title.setTextColor(Color.rgb(20,35,55));
        root.addView(title);
        urlInput = field("https://example.com", InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        root.addView(urlInput);
        targetInput = field("Button label to inspect", InputType.TYPE_CLASS_TEXT);
        root.addView(targetInput);
        LinearLayout actions = new LinearLayout(this); actions.setOrientation(LinearLayout.HORIZONTAL);
        Button load = new Button(this); load.setText("Load page"); load.setOnClickListener(v -> loadPage());
        inspectButton = new Button(this); inspectButton.setText("Inspect target"); inspectButton.setEnabled(false); inspectButton.setOnClickListener(v -> inspectTarget());
        actions.addView(load, new LinearLayout.LayoutParams(0, -2, 1));
        actions.addView(inspectButton, new LinearLayout.LayoutParams(0, -2, 1)); root.addView(actions);
        status = new TextView(this); status.setText("Not loaded"); root.addView(status);
        web = new WebView(this); root.addView(web, new LinearLayout.LayoutParams(-1, 0, 1));
        TextView logTitle = new TextView(this); logTitle.setText("Activity log"); logTitle.setTextSize(16); root.addView(logTitle);
        log = new TextView(this); log.setTextSize(12); log.setTextColor(Color.DKGRAY);
        ScrollView logs = new ScrollView(this); logs.addView(log); root.addView(logs, new LinearLayout.LayoutParams(-1, dp(86)));
        setContentView(root);
    }

    private EditText field(String hint, int type) {
        EditText e = new EditText(this); e.setSingleLine(true); e.setHint(hint); e.setInputType(type); return e;
    }

    private void configureWebView() {
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView view, String url) {
                status.setText("Loaded: " + url); inspectButton.setEnabled(true); appendLog("Page loaded: " + url);
            }
        });
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
    }

    private void loadPage() {
        String raw = urlInput.getText().toString().trim();
        try {
            URI uri = URI.create(raw);
            String scheme = uri.getScheme();
            if (uri.getHost() == null || !"https".equalsIgnoreCase(scheme)) throw new IllegalArgumentException();
            web.loadUrl(uri.toString()); status.setText("Loading…"); inspectButton.setEnabled(false);
        } catch (Exception ex) {
            status.setText("Enter a valid https URL."); appendLog("URL rejected.");
        }
    }

    private void inspectTarget() {
        String label = targetInput.getText().toString().trim();
        if (label.isEmpty()) { status.setText("Enter the exact button label to inspect."); return; }
        web.evaluateJavascript(targetScript(label, false), result -> {
            boolean found, risky;
            try {
                JSONObject match = new JSONObject(result);
                found = match.getBoolean("found");
                risky = found && match.getBoolean("risky");
            } catch (JSONException ex) {
                status.setText("Could not inspect the page."); appendLog("Inspection failed; no interaction performed."); return;
            }
            if (!found) {
                status.setText("No visible exact-label match."); appendLog("Target not found: " + label); return;
            }
            if (risky) {
                status.setText("Target is in a sensitive form; interaction blocked."); appendLog("Sensitive form detected; no interaction performed."); return;
            }
            new AlertDialog.Builder(this).setTitle("Confirm page interaction")
                    .setMessage("A visible element matches “" + label + "”. Activate it once? Only proceed on a site you are authorized to test.")
                    .setNegativeButton("Cancel", (d,w) -> appendLog("Interaction cancelled."))
                    .setPositiveButton("Activate once", (d,w) -> activateTarget(label)).show();
        });
    }

    private void activateTarget(String label) {
        web.evaluateJavascript(targetScript(label, true), result -> { status.setText("Interaction: " + result); appendLog("One confirmed target attempt: " + result); });
    }

    /** Builds the page script. Inspection and activation share one matching and risk rule. */
    private static String targetScript(String label, boolean click) {
        return "(function(){const wanted=" + JSONObject.quote(label) + ";"
                + "const norm=s=>(s||'').replace(/\\s+/g,' ').trim();"
                + "const name=x=>norm(x.innerText||x.value||x.getAttribute('aria-label'));"
                + "const e=[...document.querySelectorAll('button,[role=button],input[type=button],input[type=submit],a')].find(x=>name(x)===wanted&&x.getClientRects().length);"
                + "const form=e&&(e.form||e.closest('form'));"
                + "const fields=form?[...form.elements]:[];"
                + "const text=form?[e,form,...fields.filter(x=>/^(submit|button|image)$/.test(x.type))].map(x=>[x.innerText,x===form?'':x.value,x.getAttribute('aria-label'),x.getAttribute('alt')].join(' ')).join(' '):'';"
                + "const risky=!!form&&(/password|payment|checkout|purchase|register|sign.?up/i.test(text)||fields.some(x=>x.type==='password')||!!form.querySelector('input[type=password]'));"
                + (click
                    ? "if(!e)return 'not-found';if(risky)return 'blocked-sensitive';e.click();return 'clicked';"
                    : "return {found:!!e,risky:risky};")
                + "})()";
    }

    private void appendLog(String message) {
        String line = java.text.DateFormat.getTimeInstance().format(new java.util.Date()) + "  " + message + "\n";
        String existing = log.getText().toString(); log.setText((existing + line).length() > 12000 ? (existing + line).substring(existing.length() + line.length() - 12000) : existing + line);
    }
    private int dp(int n) { return (int)(n * getResources().getDisplayMetrics().density); }
    @Override public void onBackPressed() { if (web != null && web.canGoBack()) web.goBack(); else super.onBackPressed(); }
    @Override protected void onDestroy() { if (web != null) { web.stopLoading(); web.destroy(); } super.onDestroy(); }
}
