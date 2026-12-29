package in.rupiya.voice;

import android.Manifest;
import android.app.KeyguardManager;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.webkit.JavascriptInterface;
import android.view.WindowManager;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.Toast;
import java.util.Locale;

public class ExpenseActivity extends Activity {
    private static final int FILE = 2, AUDIO = 3;
    private WebView web;
    private ValueCallback<Uri[]> fileResult;
    private PermissionRequest pendingAudio;
    private static final int UNLOCK = 4, SAVE = 5;
    private boolean authenticating, unlocked;
    private Runnable deferredLaunch;
    private String export;
    private final Device device = new Device();

    protected boolean isWidget() { return false; }

    private final class Device {
        @JavascriptInterface public void pinWidget() {
            runOnUiThread(() -> {
                if (!unlocked || isWidget()) return;
                AppWidgetManager widgets = AppWidgetManager.getInstance(ExpenseActivity.this);
                if (!widgets.isRequestPinAppWidgetSupported() ||
                        !widgets.requestPinAppWidget(new ComponentName(ExpenseActivity.this, ExpenseWidget.class), null, null)) {
                    Toast.makeText(ExpenseActivity.this, "Long press the home screen, then choose Widgets and Rupiya.", Toast.LENGTH_LONG).show();
                }
            });
        }

        @JavascriptInterface public void closeWidget(boolean saved) {
            if (!isWidget()) return;
            runOnUiThread(() -> {
                if (saved) Toast.makeText(ExpenseActivity.this, "Expense saved", Toast.LENGTH_SHORT).show();
                finish();
            });
        }

        @JavascriptInterface public boolean locked() { return getSharedPreferences("ExpenseActivity", MODE_PRIVATE).getBoolean("lock", false); }
        @JavascriptInterface public boolean secure() { return getSharedPreferences("ExpenseActivity", MODE_PRIVATE).getBoolean("secure", false); }
        @JavascriptInterface public boolean setPrivacy(boolean lock, boolean secure) {
            if (lock && !getSystemService(KeyguardManager.class).isDeviceSecure()) return false;
            getSharedPreferences("ExpenseActivity", MODE_PRIVATE).edit().putBoolean("lock", lock).putBoolean("secure", secure).apply();
            runOnUiThread(() -> {
                if (unlocked) applyPrivacy();
            });
            return true;
        }
        @JavascriptInterface public void save(String data, boolean csv) {
            runOnUiThread(() -> {
                if (!unlocked || export != null) return;
                export = data;
                try {
                    startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE).setType(csv ? "text/csv" : "application/json")
                        .putExtra(Intent.EXTRA_TITLE, csv ? "expenses.csv" : "rupiya.json"), SAVE);
                } catch (ActivityNotFoundException e) {
                    export = null;
                    Toast.makeText(ExpenseActivity.this, "No file picker available", Toast.LENGTH_LONG).show();
                }
            });
        }
    }

    private void applyPrivacy() {
        if (device.secure() || device.locked()) getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
    }

    @Override protected void onStop() {
        if (device.locked()) {
            unlocked = false;
            web.setVisibility(View.INVISIBLE);
            web.onPause();
        }
        super.onStop();
    }

    @Override protected void onResume() {
        super.onResume();
        if (authenticating || isFinishing()) return;
        if (!unlocked && device.locked()) {
            Intent prompt = getSystemService(KeyguardManager.class)
                .createConfirmDeviceCredentialIntent("Unlock Rupiya", null);
            if (prompt == null) { finish(); return; }
            authenticating = true;
            startActivityForResult(prompt, UNLOCK);
            return;
        }
        unlocked = true;
        web.onResume();
        web.setVisibility(View.VISIBLE);
        if (deferredLaunch != null) {
            Runnable task = deferredLaunch;
            deferredLaunch = null;
            task.run();
        }
    }

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xffdad7cd);
        if (!isWidget()) root.setOnApplyWindowInsetsListener((v, insets) -> {
            v.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets.consumeSystemWindowInsets();
        });
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR |
                View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        getWindow().setStatusBarColor(0xffdad7cd);
        getWindow().setNavigationBarColor(0xffdad7cd);
        web = new WebView(this);
        web.setBackgroundColor(isWidget() ? 0xffdad7cd : 0xff15392d);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        applyPrivacy();
        web.setVisibility(View.INVISIBLE);
        web.addJavascriptInterface(device, "RupiyaDevice");
        web.setWebViewClient(new BundledUi(this));
        web.setWebChromeClient(new Chrome());
        root.addView(web);
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0, this::back);
        }
        if (isWidget()) {
            android.util.DisplayMetrics dm = getResources().getDisplayMetrics();
            getWindow().setLayout(Math.min(dm.widthPixels - (int)(20*dm.density), (int)(440*dm.density)),
                    Math.min((int)(dm.heightPixels*0.87), (int)(460*dm.density)));
        }
        if (state == null) deferredLaunch = () -> launch(getIntent());
        else deferredLaunch = () ->
                web.loadUrl(BundledUi.ORIGIN + state.getString("route", isWidget() ? "/quick" : "/"));
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (unlocked) launch(intent);
        else deferredLaunch = () -> launch(intent);
    }

    private void launch(Intent intent) {
        boolean fromHistory = (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0;
        String draft = intent.getStringExtra("expense");
        if (!fromHistory && draft != null && !draft.trim().isEmpty()) {
            showExpense(draft.trim());
            return;
        }
        Uri ref = getReferrer();
        boolean assistant = ref != null && ("com.google.android.googlequicksearchbox".equals(ref.getHost())
                || "com.google.android.apps.bard".equals(ref.getHost()));
        boolean dictate = isWidget() || assistant || intent.hasExtra("feature") || Intent.ACTION_VIEW.equals(intent.getAction());
        if (fromHistory || !dictate) {
            if (web.getUrl() == null) web.loadUrl(BundledUi.ORIGIN + "/");
            return;
        }
        // Only the private widget tap can start recording. Exported intents require a mic tap.
        web.loadUrl(BundledUi.ORIGIN + (isWidget() ? "/quick#record" : "/family#speak"));
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == UNLOCK) {
            authenticating = false;
            unlocked = result == RESULT_OK;
            if (!unlocked) finish();
            return;
        }
        if (request == SAVE) {
            if (result == RESULT_OK && export != null && data != null && data.getData() != null) {
                try (OutputStream out = getContentResolver().openOutputStream(data.getData(), "wt")) {
                    if (out == null) throw new java.io.IOException();
                    out.write(export.getBytes(StandardCharsets.UTF_8));
                } catch (Exception e) {
                    Toast.makeText(this, "Could not save file", Toast.LENGTH_LONG).show();
                }
            }
            export = null;
            return;
        }
        if (request == FILE && fileResult != null) {
            fileResult.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            fileResult = null;
        }
    }

    private void showExpense(String text) {
        if (text.length() > 1200) {
            Toast.makeText(this, "Enter a shorter expense.", Toast.LENGTH_LONG).show();
            text = "";
        }
        String path = "/family#expense=" + Uri.encode(text)
                + "&lang=" + Locale.getDefault().getLanguage();
        web.loadUrl(BundledUi.ORIGIN + path);
    }

    private class Chrome extends WebChromeClient {
        @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> result, FileChooserParams params) {
            if (fileResult != null) fileResult.onReceiveValue(null);
            fileResult = result;
            try {
                startActivityForResult(params.createIntent(), FILE);
                return true;
            } catch (ActivityNotFoundException unavailable) {
                fileResult = null;
                return false;
            }
        }

        @Override public void onPermissionRequest(PermissionRequest request) {
            if (!BundledUi.trusted(request.getOrigin()) || request.getResources().length != 1 ||
                    !PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(request.getResources()[0]) || pendingAudio != null) {
                request.deny();
            } else if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                request.grant(request.getResources());
            } else {
                pendingAudio = request;
                requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, AUDIO);
            }
        }

        @Override public void onPermissionRequestCanceled(PermissionRequest request) {
            if (pendingAudio == request) pendingAudio = null;
        }
    }

    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code == AUDIO && pendingAudio != null) {
            PermissionRequest request = pendingAudio;
            pendingAudio = null;
            if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                request.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            } else {
                request.deny();
                if (!shouldShowRequestPermissionRationale(Manifest.permission.RECORD_AUDIO) && !isFinishing()) {
                    new android.app.AlertDialog.Builder(this)
                        .setTitle("Allow microphone access")
                        .setMessage("Open Permissions, then Microphone. Return to Rupiya and tap the mic again.")
                        .setNegativeButton("Cancel", null)
                        .setPositiveButton("App settings", (dialog, which) -> startActivity(
                            new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                Uri.parse("package:" + getPackageName()))))
                        .show();
                }
            }
        }
    }

    private void back() {
        if (isWidget()) finish();
        else if (web.canGoBack()) web.goBack();
        else if (!moveTaskToBack(true)) finish();
    }

    @Override public void onBackPressed() { back(); }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        if (web.getUrl() != null) state.putString("route", Uri.parse(web.getUrl()).getPath());
    }

    @Override protected void onDestroy() {
        if (fileResult != null) fileResult.onReceiveValue(null);
        web.destroy();
        super.onDestroy();
    }
}
