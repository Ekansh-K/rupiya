package in.rupiya.voice;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.webkit.MimeTypeMap;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.IOException;
import java.util.Collections;

final class BundledUi extends WebViewClient {
    static final String ORIGIN = "https://rupiya-pi.vercel.app";
    private final Activity activity;

    BundledUi(Activity activity) { this.activity = activity; }

    static boolean trusted(Uri url) {
        return "https".equals(url.getScheme()) && "rupiya-pi.vercel.app".equals(url.getAuthority());
    }

    @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
        Uri url = request.getUrl();
        if (trusted(url)) return false;
        if (request.isForMainFrame() && request.hasGesture() &&
                ("https".equals(url.getScheme()) || "upi".equals(url.getScheme()) ||
                 "mailto".equals(url.getScheme()) || "tel".equals(url.getScheme()))) {
            try {
                activity.startActivity(new Intent(Intent.ACTION_VIEW, url));
            } catch (ActivityNotFoundException missing) {
                Toast.makeText(activity, "No app available to open this link.", Toast.LENGTH_SHORT).show();
            }
        }
        return true;
    }

    private static WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null, null);
    }

    @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
        Uri url = request.getUrl();
        if (!trusted(url)) return missing();
        String path = url.getPath();
        if (path == null || path.contains("..") || path.contains("\\")) return missing();
        // Only the API goes over the network. Never load remote pages or scripts.
        if (path.startsWith("/api/") && !request.isForMainFrame()) return null;
        if (path.equals("/")) path = "/index.html";
        // Next's client requests flattened segment names for nested pages.
        if (path.endsWith(".__PAGE__.txt") && !path.equals("/__next.__PAGE__.txt")) {
            path = path.replace(".__PAGE__.txt", "/__PAGE__.txt");
        }
        if (!path.contains(".")) path += ".html";
        String ext = path.substring(path.lastIndexOf('.') + 1);
        String mime = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
        if (ext.equals("js")) mime = "application/javascript";
        if (ext.equals("txt")) mime = "text/x-component";
        if (ext.equals("woff2")) mime = "font/woff2";
        if (mime == null) mime = "application/octet-stream";
        try {
            return new WebResourceResponse(mime, "UTF-8", 200, "OK",
                    Collections.singletonMap("Content-Security-Policy",
                            "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; " +
                            "img-src 'self' data: blob:; media-src 'self' data: blob:; object-src 'none'; frame-src 'none'; base-uri 'none'"),
                    activity.getAssets().open(path.substring(1)));
        } catch (IOException missing) {
            return missing();
        }
    }
}

