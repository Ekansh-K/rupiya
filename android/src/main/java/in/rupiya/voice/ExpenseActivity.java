package in.rupiya.voice;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.speech.RecognizerIntent;
import android.view.View;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.Toast;
import java.util.ArrayList;
import java.util.Locale;

public class ExpenseActivity extends Activity {
    private static final int DICTATE = 1, FILE = 2, AUDIO = 3;
    private WebView web;
    private ValueCallback<Uri[]> fileResult;
    private PermissionRequest pendingAudio;
    private boolean listening;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xffdad7cd);
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            v.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets.consumeSystemWindowInsets();
        });
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR |
                View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        getWindow().setStatusBarColor(0xffdad7cd);
        getWindow().setNavigationBarColor(0xffdad7cd);
        web = new WebView(this);
        web.setBackgroundColor(0xffdad7cd);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        web.setWebViewClient(new BundledUi(this));
        web.setWebChromeClient(new Chrome());
        root.addView(web);
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0, this::back);
        }
        if (state != null) {
            listening = state.getBoolean("listening");
            web.loadUrl(BundledUi.ORIGIN + state.getString("route", "/"));
        } else {
            web.loadUrl(BundledUi.ORIGIN + "/");
            launch(getIntent());
        }
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        launch(intent);
    }

    private void launch(Intent intent) {
        if (listening || (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        if (Intent.ACTION_MAIN.equals(intent.getAction())) {
            Uri ref = getReferrer();
            boolean assistant = ref != null && ("com.google.android.googlequicksearchbox".equals(ref.getHost())
                    || "com.google.android.apps.bard".equals(ref.getHost()));
            if (!assistant && (intent.getFlags() & Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED) != 0) return;
        } else {
            String draft = intent.getStringExtra("expense");
            if (draft != null && !draft.trim().isEmpty()) {
                showExpense(draft.trim(), false);
                return;
            }
        }
        Intent speech = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault().toLanguageTag())
                .putExtra(RecognizerIntent.EXTRA_PROMPT, getString(R.string.prompt));
        try {
            listening = true;
            startActivityForResult(speech, DICTATE);
        } catch (ActivityNotFoundException | SecurityException unavailable) {
            listening = false;
            Toast.makeText(this, "Voice input unavailable. Enter your expense below.", Toast.LENGTH_LONG).show();
            showExpense("", false);
        }
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == FILE && fileResult != null) {
            fileResult.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            fileResult = null;
        }
        if (request != DICTATE) return;
        listening = false;
        if (result == RESULT_CANCELED) return;
        ArrayList<String> words = result == RESULT_OK && data != null
                ? data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS) : null;
        String text = words == null || words.isEmpty() || words.get(0) == null ? "" : words.get(0).trim();
        if (text.isEmpty()) Toast.makeText(this, "No speech detected. Try Dictate again.", Toast.LENGTH_LONG).show();
        showExpense(text, !text.isEmpty());
    }

    private void showExpense(String text, boolean spoken) {
        if (text.length() > 1200) {
            Toast.makeText(this, "Enter a shorter expense.", Toast.LENGTH_LONG).show();
            text = "";
        }
        web.loadUrl(BundledUi.ORIGIN + "/family#expense=" + Uri.encode(text)
                + "&lang=" + Locale.getDefault().getLanguage() + (spoken ? "&spoken=1" : ""));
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
        if (web.canGoBack()) web.goBack();
        else if (!moveTaskToBack(true)) finish();
    }

    @Override public void onBackPressed() { back(); }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        state.putBoolean("listening", listening);
        if (web.getUrl() != null) state.putString("route", Uri.parse(web.getUrl()).getPath());
    }

    @Override protected void onDestroy() {
        if (fileResult != null) fileResult.onReceiveValue(null);
        web.destroy();
        super.onDestroy();
    }
}
