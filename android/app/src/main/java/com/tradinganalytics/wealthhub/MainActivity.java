package com.tradinganalytics.wealthhub;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.View;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginHandle;
import ee.forgr.capacitor.social.login.GoogleProvider;
import ee.forgr.capacitor.social.login.ModifiedMainActivityForSocialLoginPlugin;
import ee.forgr.capacitor.social.login.SocialLoginPlugin;

public class MainActivity extends BridgeActivity implements ModifiedMainActivityForSocialLoginPlugin {

    private static final int SYSTEM_BAR_BG_COLOR = Color.parseColor("#0d1117");

    @Override
    @SuppressWarnings("deprecation")
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppUpdaterPlugin.class);
        registerPlugin(GoogleDriveAuthPlugin.class);
        registerPlugin(BackgroundAlertsPlugin.class);
        super.onCreate(savedInstanceState);

        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);

        View decorView = getWindow().getDecorView();
        decorView.setBackgroundColor(SYSTEM_BAR_BG_COLOR);

        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) {
            getWindow().setStatusBarColor(SYSTEM_BAR_BG_COLOR);
            getWindow().setNavigationBarColor(SYSTEM_BAR_BG_COLOR);
        }

        WindowInsetsControllerCompat insetsController =
            WindowCompat.getInsetsController(getWindow(), decorView);
        if (insetsController != null) {
            insetsController.setAppearanceLightStatusBars(false);
            insetsController.setAppearanceLightNavigationBars(false);
        }

        View contentView = findViewById(android.R.id.content);
        if (contentView != null) {
            contentView.setBackgroundColor(SYSTEM_BAR_BG_COLOR);
            ViewCompat.setOnApplyWindowInsetsListener(contentView, (v, windowInsets) -> {
                Insets systemBars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                Insets ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
                int bottomInset = Math.max(systemBars.bottom, ime.bottom);
                v.setPadding(systemBars.left, systemBars.top, systemBars.right, bottomInset);
                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(contentView);
        }

        decorView.post(() -> handleArticleIntent(getIntent()));
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleArticleIntent(intent);
    }

    private void handleArticleIntent(Intent intent) {
        if (intent == null) return;
        String rawUrl = intent.getStringExtra(BackgroundNewsJobService.EXTRA_ARTICLE_URL);
        if (rawUrl == null) return;
        intent.removeExtra(BackgroundNewsJobService.EXTRA_ARTICLE_URL);
        String safeUrl = BackgroundNewsJobService.sanitizeHttpUrl(rawUrl);
        if (safeUrl == null) return;
        try {
            Intent viewIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(safeUrl));
            viewIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(viewIntent);
        } catch (ActivityNotFoundException | SecurityException | IllegalArgumentException e) {
            Log.w("MainActivity", "Unable to open article URL: " + e.getMessage());
        }
    }

    @Override
    public void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);

        if (requestCode >= GoogleProvider.REQUEST_AUTHORIZE_GOOGLE_MIN && requestCode < GoogleProvider.REQUEST_AUTHORIZE_GOOGLE_MAX) {
            PluginHandle pluginHandle = getBridge().getPlugin("SocialLogin");
            if (pluginHandle == null) {
                Log.i("Google Activity Result", "SocialLogin handle is null");
                return;
            }
            Plugin plugin = pluginHandle.getInstance();
            if (!(plugin instanceof SocialLoginPlugin)) {
                Log.i("Google Activity Result", "SocialLogin plugin instance is not SocialLoginPlugin");
                return;
            }
            ((SocialLoginPlugin) plugin).handleGoogleLoginIntent(requestCode, data);
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        getSharedPreferences(BackgroundNewsJobService.PREFS_NAME, MODE_PRIVATE)
            .edit()
            .putBoolean(BackgroundNewsJobService.KEY_IN_FOREGROUND, true)
            .apply();
    }

    @Override
    public void onPause() {
        super.onPause();
        getSharedPreferences(BackgroundNewsJobService.PREFS_NAME, MODE_PRIVATE)
            .edit()
            .putBoolean(BackgroundNewsJobService.KEY_IN_FOREGROUND, false)
            .apply();
    }

    @Override
    public void IHaveModifiedTheMainActivityForTheUseWithSocialLoginPlugin() {
        // Required marker for @capgo/capacitor-social-login custom OAuth scopes (Google Drive)
    }
}
