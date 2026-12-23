package com.sarix.app;

import android.Manifest;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Window;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends BridgeActivity {
    private static final int SARI_PERMISSIONS_REQUEST_CODE = 1001;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        if (window != null) {
            int darkBg = Color.parseColor("#09090B");
            window.setStatusBarColor(darkBg);
            window.setNavigationBarColor(darkBg);
        }

        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebSettings settings = this.bridge.getWebView().getSettings();
            settings.setMediaPlaybackRequiresUserGesture(false);
            settings.setDomStorageEnabled(true);
            settings.setDatabaseEnabled(true);
            settings.setAllowFileAccess(true);
            settings.setSupportMultipleWindows(false);

            this.bridge.setWebViewClient(new BridgeWebViewClient(this.bridge) {
                @Override
                public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                    if (request != null && !request.isForMainFrame()) {
                        return false;
                    }
                    Uri uri = request != null ? request.getUrl() : null;
                if (uri != null && "sarix-dev.github.io".equalsIgnoreCase(uri.getHost())) {
                    return false;
                }
                    if (handleExternalNavigation(uri)) {
                        return true;
                    }
                    return super.shouldOverrideUrlLoading(view, request);
                }

                @Override
                @SuppressWarnings("deprecation")
                public boolean shouldOverrideUrlLoading(WebView view, String url) {
                    Uri uri = url != null ? Uri.parse(url) : null;
                    if (uri != null && "sarix-dev.github.io".equalsIgnoreCase(uri.getHost())) {
                        return false;
                    }
                    if (handleExternalNavigation(uri)) {
                        return true;
                    }
                    return super.shouldOverrideUrlLoading(view, url);
                }
            });
        }

        requestAppPermissionsIfNeeded();
    }

    private boolean isInternalAppHost(String host) {
        if (host == null || host.isEmpty()) {
            return true;
        }
        String normalized = host.toLowerCase();
        return normalized.equals("localhost")
            || normalized.equals("127.0.0.1")
            || normalized.endsWith(".run.app");
    }

    private boolean handleExternalNavigation(Uri uri) {
        if (uri == null) {
            return false;
        }

        String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase() : "";
        if (scheme.isEmpty() || scheme.equals("data") || scheme.equals("blob") || scheme.equals("about") || scheme.equals("javascript")) {
            return false;
        }

        if (!scheme.equals("http") && !scheme.equals("https")) {
            launchExternalUri(uri, scheme);
            return true;
        }

        if (!isInternalAppHost(uri.getHost())) {
            launchExternalUri(uri, scheme);
            return true;
        }

        return false;
    }

    private void launchExternalUri(Uri uri, String scheme) {
        String rawUrl = uri.toString();
        String host = uri.getHost() != null ? uri.getHost().toLowerCase() : "";

        // Intercept https://wa.me/... and https://api.whatsapp.com/... to open native WhatsApp directly
        // without hitting an intermediate WebView page that redirects to whatsapp://send/?app_absent=0
        if ((scheme.equals("http") || scheme.equals("https"))
                && (host.equals("wa.me") || host.equals("www.wa.me") || host.equals("api.whatsapp.com"))) {
            Uri.Builder waBuilder = new Uri.Builder().scheme("whatsapp").authority("send");
            String phone = null;
            if (host.endsWith("wa.me")) {
                String path = uri.getPath();
                if (path != null) {
                    String cleaned = path.replaceAll("^/+|/+$", "");
                    if (!cleaned.isEmpty() && !cleaned.equalsIgnoreCase("send") && !cleaned.equalsIgnoreCase("message")) {
                        phone = cleaned.replaceAll("[^0-9]", "");
                    }
                }
            }
            if (phone == null || phone.isEmpty()) {
                String qPhone = uri.getQueryParameter("phone");
                if (qPhone != null && !qPhone.isEmpty()) {
                    phone = qPhone.replaceAll("[^0-9]", "");
                }
            }
            if (phone != null && !phone.isEmpty()) {
                waBuilder.appendQueryParameter("phone", phone);
            }
            String text = uri.getQueryParameter("text");
            if (text != null && !text.isEmpty()) {
                waBuilder.appendQueryParameter("text", text);
            }
            try {
                Intent waIntent = new Intent(Intent.ACTION_VIEW, waBuilder.build());
                waIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(waIntent);
                return;
            } catch (ActivityNotFoundException ignored) {
                // WhatsApp not installed -> fall through to external browser
            } catch (Exception ignored) {
                // Fall through to standard VIEW intent
            }
        }

        if (scheme.equals("intent")) {
            try {
                Intent parsed = Intent.parseUri(rawUrl, Intent.URI_INTENT_SCHEME);
                parsed.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(parsed);
                return;
            } catch (Exception ex) {
                try {
                    Intent fallbackSource = Intent.parseUri(rawUrl, Intent.URI_INTENT_SCHEME);
                    String fallbackUrl = fallbackSource.getStringExtra("browser_fallback_url");
                    if (fallbackUrl != null && !fallbackUrl.isEmpty()) {
                        Intent fallbackIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(fallbackUrl));
                        fallbackIntent.addCategory(Intent.CATEGORY_BROWSABLE);
                        fallbackIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(fallbackIntent);
                    }
                } catch (Exception ignored) {
                    // Prevent WebView navigation crash on unresolvable intent:// URL
                }
                return;
            }
        }

        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
            if (scheme.equals("http") || scheme.equals("https")) {
                intent.addCategory(Intent.CATEGORY_BROWSABLE);
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
        } catch (ActivityNotFoundException e) {
            // Graceful fallback when native app (e.g. WhatsApp/Telegram) is not installed
            String fallbackUrl = null;
            if (scheme.equals("whatsapp")) {
                String phone = uri.getQueryParameter("phone");
                String text = uri.getQueryParameter("text");
                StringBuilder fb = new StringBuilder("https://wa.me/");
                if (phone != null && !phone.isEmpty()) {
                    fb.append(Uri.encode(phone.replaceAll("[^0-9]", "")));
                }
                if (text != null && !text.isEmpty()) {
                    fb.append("?text=").append(Uri.encode(text));
                }
                fallbackUrl = fb.toString();
            } else if (scheme.equals("tg")) {
                String shareUrl = uri.getQueryParameter("url");
                String text = uri.getQueryParameter("text");
                if (shareUrl != null) {
                    fallbackUrl = "https://t.me/share/url?url=" + Uri.encode(shareUrl)
                        + (text != null ? "&text=" + Uri.encode(text) : "");
                } else {
                    fallbackUrl = "https://t.me/";
                }
            }

            if (fallbackUrl != null) {
                try {
                    Intent webIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(fallbackUrl));
                    webIntent.addCategory(Intent.CATEGORY_BROWSABLE);
                    webIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(webIntent);
                } catch (Exception ignored) {
                    // Ignore if no browser available
                }
            }
        } catch (Exception ignored) {
            // Ignore malformed external URIs safely
        }
    }

    private void requestAppPermissionsIfNeeded() {
        List<String> needed = new ArrayList<>();

        String[] basePermissions = new String[] {
            Manifest.permission.CAMERA,
            Manifest.permission.RECORD_AUDIO
        };
        for (String perm : basePermissions) {
            if (ContextCompat.checkSelfPermission(this, perm) != PackageManager.PERMISSION_GRANTED) {
                needed.add(perm);
            }
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            String[] api33Permissions = new String[] {
                Manifest.permission.READ_MEDIA_VIDEO,
                Manifest.permission.READ_MEDIA_IMAGES,
                Manifest.permission.READ_MEDIA_AUDIO,
                Manifest.permission.POST_NOTIFICATIONS
            };
            for (String perm : api33Permissions) {
                if (ContextCompat.checkSelfPermission(this, perm) != PackageManager.PERMISSION_GRANTED) {
                    needed.add(perm);
                }
            }
        } else {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.READ_EXTERNAL_STORAGE)
                != PackageManager.PERMISSION_GRANTED) {
                needed.add(Manifest.permission.READ_EXTERNAL_STORAGE);
            }
        }

        if (!needed.isEmpty()) {
            ActivityCompat.requestPermissions(
                this,
                needed.toArray(new String[0]),
                SARI_PERMISSIONS_REQUEST_CODE
            );
        }
    }
}
