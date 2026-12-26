package com.vibespace.app;

import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.ColorDrawable;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.activity.EdgeToEdge;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private static final String PREFS_NAME = "vibespace_privacy_native";
    private static final String KEY_PRIVACY_CURTAIN = "privacy_curtain";

    private View privacyCurtainView;
    private volatile boolean curtainEnabled = false;

    public class VibePrivacyBridge {
        /**
         * Called automatically by ScreenShieldController:
         * - true (blocked) by default everywhere & on other users' posts/profiles
         * - false (allowed) ONLY on the signed-in user's own profile & own posts
         */
        @JavascriptInterface
        public void setScreenSecure(boolean enabled) {
            runOnUiThread(() -> applyScreenSecureFlag(enabled));
        }

        @JavascriptInterface
        public boolean isScreenSecure() {
            return (getWindow().getAttributes().flags & WindowManager.LayoutParams.FLAG_SECURE) != 0;
        }

        @JavascriptInterface
        public void setPrivacyCurtain(boolean enabled) {
            curtainEnabled = enabled;
            getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
                .edit()
                .putBoolean(KEY_PRIVACY_CURTAIN, enabled)
                .apply();
            runOnUiThread(() -> {
                if (!enabled && privacyCurtainView != null) {
                    privacyCurtainView.setVisibility(View.GONE);
                }
            });
        }

        @JavascriptInterface
        public boolean isPrivacyCurtain() {
            return getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
                .getBoolean(KEY_PRIVACY_CURTAIN, false);
        }
    }

    private void applyScreenSecureFlag(boolean enabled) {
        if (enabled) {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        } else {
            getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
        }
    }

    private void showCurtainIfEnabled() {
        if (curtainEnabled && privacyCurtainView != null) {
            privacyCurtainView.setVisibility(View.VISIBLE);
            privacyCurtainView.bringToFront();
        }
    }

    private void hideCurtain() {
        if (privacyCurtainView != null) {
            privacyCurtainView.setVisibility(View.GONE);
        }
    }

    private View buildNativePrivacyCurtain() {
        FrameLayout overlay = new FrameLayout(this);
        overlay.setBackgroundColor(Color.parseColor("#060911"));
        overlay.setClickable(true);
        overlay.setFocusable(true);
        overlay.setVisibility(View.GONE);

        LinearLayout center = new LinearLayout(this);
        center.setOrientation(LinearLayout.VERTICAL);
        center.setGravity(Gravity.CENTER);

        TextView brand = new TextView(this);
        brand.setText("VibeSpace");
        brand.setTextColor(Color.parseColor("#E0F2FE"));
        brand.setTextSize(TypedValue.COMPLEX_UNIT_SP, 22);
        brand.setTypeface(brand.getTypeface(), Typeface.BOLD);
        brand.setGravity(Gravity.CENTER);

        TextView badge = new TextView(this);
        badge.setText("Privacy Shield Active");
        badge.setTextColor(Color.parseColor("#7DD3FC"));
        badge.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        badge.setGravity(Gravity.CENTER);
        badge.setPadding(0, 12, 0, 0);

        center.addView(brand);
        center.addView(badge);

        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT,
            ViewGroup.LayoutParams.WRAP_CONTENT,
            Gravity.CENTER
        );
        overlay.addView(center, lp);
        return overlay;
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        // Enforce screenshot & screen-recording shield ON by default from frame 0
        applyScreenSecureFlag(true);

        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        curtainEnabled = prefs.getBoolean(KEY_PRIVACY_CURTAIN, false);

        // Seamless Instagram/X-matched obsidian surface (#060911)
        int bgColor = Color.parseColor("#060911");
        getWindow().setBackgroundDrawable(new ColorDrawable(bgColor));
        View decorView = getWindow().getDecorView();
        decorView.setBackgroundColor(bgColor);

        WindowInsetsControllerCompat insetsController =
            WindowCompat.getInsetsController(getWindow(), decorView);
        if (insetsController != null) {
            insetsController.setAppearanceLightStatusBars(false);
            insetsController.setAppearanceLightNavigationBars(false);
        }

        View contentView = findViewById(android.R.id.content);
        if (contentView != null) {
            ViewCompat.setOnApplyWindowInsetsListener(contentView, (v, windowInsets) -> {
                Insets systemBars = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars());
                v.setPadding(systemBars.left, systemBars.top, systemBars.right, systemBars.bottom);
                return windowInsets;
            });

            if (contentView instanceof FrameLayout) {
                privacyCurtainView = buildNativePrivacyCurtain();
                ((FrameLayout) contentView).addView(
                    privacyCurtainView,
                    new FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT
                    )
                );
            }
        }

        if (getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            webView.setBackgroundColor(bgColor);
            webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
            webView.setVerticalScrollBarEnabled(false);
            webView.addJavascriptInterface(new VibePrivacyBridge(), "VibeNativePrivacy");
            WebSettings settings = webView.getSettings();
            settings.setTextZoom(100);
            settings.setDomStorageEnabled(true);
            settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        }
    }

    @Override
    public void onPause() {
        showCurtainIfEnabled();
        super.onPause();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (!hasFocus) {
            showCurtainIfEnabled();
        } else {
            hideCurtain();
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        if (hasWindowFocus()) {
            hideCurtain();
        }
    }
}
