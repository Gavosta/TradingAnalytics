package com.tradinganalytics.wealthhub;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Locale;

@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {

    private static final int MAX_REDIRECTS = 6;
    private static final long MIN_APK_BYTES = 100 * 1024L;

    private static boolean isAllowedGitHubHost(String host) {
        if (host == null) return false;
        String lower = host.toLowerCase(Locale.US);
        return lower.equals("github.com")
            || lower.equals("api.github.com")
            || lower.endsWith(".githubusercontent.com");
    }

    @PluginMethod
    public void getAppVersion(PluginCall call) {
        try {
            PackageManager pm = getContext().getPackageManager();
            String pkg = getContext().getPackageName();
            PackageInfo info = pm.getPackageInfo(pkg, 0);
            long versionCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? info.getLongVersionCode()
                : info.versionCode;

            JSObject ret = new JSObject();
            ret.put("versionName", info.versionName != null ? info.versionName : "1.0.0");
            ret.put("versionCode", versionCode);
            ret.put("packageName", pkg);
            ret.put("canInstallPackages", Build.VERSION.SDK_INT < Build.VERSION_CODES.O || pm.canRequestPackageInstalls());
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Impossible de lire la version installée : " + e.getMessage());
        }
    }

    @PluginMethod
    public void openInstallPermissionSettings(PluginCall call) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                Intent intent = new Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + getContext().getPackageName())
                );
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);
            }
            call.resolve();
        } catch (Exception e) {
            call.reject("Impossible d'ouvrir les paramètres d'installation : " + e.getMessage());
        }
    }

    @PluginMethod
    public void downloadAndInstallApk(PluginCall call) {
        final String rawUrl = call.getString("url", "");
        final String versionTag = call.getString("versionTag", "latest");

        if (rawUrl == null || rawUrl.trim().isEmpty()) {
            call.reject("URL de téléchargement APK manquante.");
            return;
        }

        try {
            URL initialUrl = new URL(rawUrl.trim());
            if (!"https".equalsIgnoreCase(initialUrl.getProtocol()) || !isAllowedGitHubHost(initialUrl.getHost())) {
                call.reject("Source APK non autorisée. Seules les releases HTTPS GitHub sont acceptées.");
                return;
            }
        } catch (Exception e) {
            call.reject("URL APK invalide.");
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !getContext().getPackageManager().canRequestPackageInstalls()) {
            try {
                Intent settingsIntent = new Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + getContext().getPackageName())
                );
                settingsIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(settingsIntent);
            } catch (Exception ignored) {
                // UI will guide the user
            }
            JSObject ret = new JSObject();
            ret.put("status", "permission_required");
            call.resolve(ret);
            return;
        }

        new Thread(() -> {
            HttpURLConnection conn = null;
            InputStream in = null;
            FileOutputStream out = null;
            try {
                String currentUrl = rawUrl.trim();
                int redirects = 0;

                while (true) {
                    URL url = new URL(currentUrl);
                    if (!"https".equalsIgnoreCase(url.getProtocol()) || !isAllowedGitHubHost(url.getHost())) {
                        throw new SecurityException("Redirection non autorisée vers " + url.getHost());
                    }

                    conn = (HttpURLConnection) url.openConnection();
                    conn.setInstanceFollowRedirects(false);
                    conn.setConnectTimeout(15000);
                    conn.setReadTimeout(30000);
                    conn.setRequestProperty("User-Agent", "TradingAnalytics-Android-Updater");
                    conn.setRequestProperty("Accept", "application/octet-stream");
                    conn.connect();

                    int code = conn.getResponseCode();
                    if (code == HttpURLConnection.HTTP_MOVED_PERM
                        || code == HttpURLConnection.HTTP_MOVED_TEMP
                        || code == HttpURLConnection.HTTP_SEE_OTHER
                        || code == 307
                        || code == 308) {
                        String location = conn.getHeaderField("Location");
                        conn.disconnect();
                        conn = null;
                        if (location == null || location.isEmpty() || ++redirects > MAX_REDIRECTS) {
                            throw new IllegalStateException("Redirection GitHub invalide.");
                        }
                        currentUrl = new URL(url, location).toString();
                        continue;
                    }

                    if (code < 200 || code >= 300) {
                        throw new IllegalStateException("Échec du téléchargement (HTTP " + code + ").");
                    }
                    break;
                }

                long totalBytes = conn.getContentLengthLong();
                File updatesDir = new File(getContext().getCacheDir(), "updates");
                if (!updatesDir.exists() && !updatesDir.mkdirs()) {
                    throw new IllegalStateException("Impossible de créer le dossier de mise à jour.");
                }

                File[] existing = updatesDir.listFiles();
                if (existing != null) {
                    for (File f : existing) {
                        if (f.isFile()) f.delete();
                    }
                }

                String safeTag = versionTag.replaceAll("[^a-zA-Z0-9._-]", "");
                File apkFile = new File(updatesDir, "TradingAnalytics-" + (safeTag.isEmpty() ? "update" : safeTag) + ".apk");

                in = conn.getInputStream();
                out = new FileOutputStream(apkFile);
                byte[] buffer = new byte[16 * 1024];
                long downloaded = 0;
                int read;
                int lastProgress = -1;

                while ((read = in.read(buffer)) != -1) {
                    out.write(buffer, 0, read);
                    downloaded += read;
                    if (totalBytes > 0) {
                        int percent = (int) Math.min(100, (downloaded * 100L) / totalBytes);
                        if (percent != lastProgress) {
                            lastProgress = percent;
                            JSObject progress = new JSObject();
                            progress.put("percent", percent);
                            progress.put("downloadedBytes", downloaded);
                            progress.put("totalBytes", totalBytes);
                            notifyListeners("updateProgress", progress);
                        }
                    }
                }

                out.flush();
                out.close();
                out = null;
                in.close();
                in = null;
                conn.disconnect();
                conn = null;

                if (downloaded < MIN_APK_BYTES) {
                    apkFile.delete();
                    throw new IllegalStateException("Le fichier APK téléchargé est invalide ou incomplet.");
                }

                try (FileInputStream check = new FileInputStream(apkFile)) {
                    byte[] magic = new byte[2];
                    if (check.read(magic) != 2 || magic[0] != 0x50 || magic[1] != 0x4B) {
                        apkFile.delete();
                        throw new IllegalStateException("Le fichier téléchargé n'est pas un paquet APK valide.");
                    }
                }

                JSObject completeProgress = new JSObject();
                completeProgress.put("percent", 100);
                completeProgress.put("downloadedBytes", downloaded);
                completeProgress.put("totalBytes", downloaded);
                notifyListeners("updateProgress", completeProgress);

                Uri apkUri = FileProvider.getUriForFile(
                    getContext(),
                    getContext().getPackageName() + ".fileprovider",
                    apkFile
                );

                Intent installIntent = new Intent(Intent.ACTION_VIEW);
                installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
                installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);

                getActivity().runOnUiThread(() -> {
                    try {
                        getContext().startActivity(installIntent);
                        JSObject ret = new JSObject();
                        ret.put("status", "installer_launched");
                        call.resolve(ret);
                    } catch (Exception ex) {
                        call.reject("Impossible de lancer l'installateur Android : " + ex.getMessage());
                    }
                });
            } catch (Exception e) {
                call.reject("Erreur lors de la mise à jour : " + e.getMessage());
            } finally {
                try { if (out != null) out.close(); } catch (Exception ignored) {}
                try { if (in != null) in.close(); } catch (Exception ignored) {}
                if (conn != null) conn.disconnect();
            }
        }).start();
    }
}
