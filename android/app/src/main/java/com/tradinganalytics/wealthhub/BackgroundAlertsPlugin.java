package com.tradinganalytics.wealthhub;

import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.util.Log;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.List;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Capacitor bridge to configure the persisted native BackgroundNewsJobService
 * and share deduplication keys between foreground WebView and closed-app background runs.
 */
@CapacitorPlugin(name = "BackgroundAlerts")
public class BackgroundAlertsPlugin extends Plugin {

    private static final String TAG = "BackgroundAlertsPlugin";
    private static final long PERIOD_MS = 15L * 60_000L; // Minimum Android JobScheduler interval

    @PluginMethod
    public void configure(PluginCall call) {
        try {
            Context context = getContext();
            SharedPreferences prefs = context.getSharedPreferences(
                BackgroundNewsJobService.PREFS_NAME,
                Context.MODE_PRIVATE
            );

            boolean enabled = call.getBoolean("enabled", false);
            boolean newsEnabled = call.getBoolean("newsEnabled", true);
            String language = call.getString("language", "fr");
            if (language == null || (!language.equals("en") && !language.equals("fr"))) {
                language = "fr";
            }

            JSArray rulesArr = call.getArray("favoriteRules");
            String rulesJson = rulesArr != null ? rulesArr.toString() : "[]";

            JSArray sourceRulesArr = call.getArray("sourceRules");
            String sourceRulesJson = sourceRulesArr != null ? sourceRulesArr.toString() : "[]";

            SharedPreferences.Editor editor = prefs.edit();
            editor.putBoolean(BackgroundNewsJobService.KEY_ENABLED, enabled);
            editor.putBoolean(BackgroundNewsJobService.KEY_NEWS_ENABLED, newsEnabled);
            editor.putString(BackgroundNewsJobService.KEY_LANGUAGE, language);
            editor.putString(BackgroundNewsJobService.KEY_RULES, rulesJson);
            editor.putString(BackgroundNewsJobService.KEY_SOURCE_RULES, sourceRulesJson);
            editor.apply();

            // Merge seen keys from JS with any already recorded by the background service
            JSArray jsSeenKeys = call.getArray("seenKeys");
            if (jsSeenKeys != null) {
                Set<String> mergedKeys = BackgroundNewsJobService.loadSeenKeys(prefs);
                for (int i = 0; i < jsSeenKeys.length(); i++) {
                    String k = jsSeenKeys.optString(i, "").trim();
                    if (!k.isEmpty()) mergedKeys.add(k);
                }
                BackgroundNewsJobService.saveSeenKeys(prefs, mergedKeys);
            }

            long now = System.currentTimeMillis();
            JSArray jsTokens = call.getArray("seenTokens");
            if (jsTokens != null) {
                List<BackgroundNewsJobService.TokenEntry> mergedTokens =
                    BackgroundNewsJobService.loadSeenTokens(prefs, now);
                for (int i = 0; i < jsTokens.length(); i++) {
                    JSONObject obj = jsTokens.optJSONObject(i);
                    if (obj == null) continue;
                    long sentAt = obj.optLong("sentAt", 0L);
                    JSONArray toks = obj.optJSONArray("tokens");
                    if (toks == null) continue;
                    java.util.Set<String> set = new java.util.HashSet<>();
                    for (int j = 0; j < toks.length(); j++) {
                        String t = toks.optString(j, "").trim();
                        if (!t.isEmpty()) set.add(t);
                    }
                    if (set.size() >= 4) {
                        mergedTokens.add(new BackgroundNewsJobService.TokenEntry(set, sentAt > 0 ? sentAt : now));
                    }
                }
                BackgroundNewsJobService.saveSeenTokens(prefs, mergedTokens, now);
            }

            JobScheduler scheduler = (JobScheduler) context.getSystemService(Context.JOB_SCHEDULER_SERVICE);
            if (scheduler != null) {
                boolean hasRules = (rulesArr != null && rulesArr.length() > 0)
                    || (sourceRulesArr != null && sourceRulesArr.length() > 0);
                if (enabled && newsEnabled && hasRules) {
                    boolean alreadyScheduled = false;
                    for (JobInfo info : scheduler.getAllPendingJobs()) {
                        if (info.getId() == BackgroundNewsJobService.JOB_ID) {
                            alreadyScheduled = true;
                            break;
                        }
                    }
                    if (!alreadyScheduled) {
                        ComponentName serviceComponent = new ComponentName(context, BackgroundNewsJobService.class);
                        JobInfo jobInfo = new JobInfo.Builder(BackgroundNewsJobService.JOB_ID, serviceComponent)
                            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                            .setPeriodic(PERIOD_MS)
                            .setPersisted(true)
                            .build();
                        int result = scheduler.schedule(jobInfo);
                        Log.i(TAG, "Scheduled BackgroundNewsJobService result=" + result);
                    }
                } else {
                    scheduler.cancel(BackgroundNewsJobService.JOB_ID);
                }
            }

            JSObject ret = new JSObject();
            ret.put("scheduled", enabled && newsEnabled);
            call.resolve(ret);
        } catch (Exception e) {
            Log.w(TAG, "configure error: " + e.getMessage());
            call.resolve(new JSObject().put("scheduled", false));
        }
    }

    @PluginMethod
    public void getSeenSnapshot(PluginCall call) {
        try {
            SharedPreferences prefs = getContext().getSharedPreferences(
                BackgroundNewsJobService.PREFS_NAME,
                Context.MODE_PRIVATE
            );
            long now = System.currentTimeMillis();
            Set<String> keys = BackgroundNewsJobService.loadSeenKeys(prefs);
            List<BackgroundNewsJobService.TokenEntry> tokens =
                BackgroundNewsJobService.loadSeenTokens(prefs, now);

            JSArray keyArr = new JSArray();
            for (String k : keys) keyArr.put(k);

            JSArray tokArr = new JSArray();
            for (BackgroundNewsJobService.TokenEntry e : tokens) {
                JSObject obj = new JSObject();
                obj.put("sentAt", e.sentAt);
                JSArray t = new JSArray();
                for (String s : e.tokens) t.put(s);
                obj.put("tokens", t);
                tokArr.put(obj);
            }

            JSObject ret = new JSObject();
            ret.put("seenKeys", keyArr);
            ret.put("seenTokens", tokArr);
            call.resolve(ret);
        } catch (Exception e) {
            JSObject ret = new JSObject();
            ret.put("seenKeys", new JSArray());
            ret.put("seenTokens", new JSArray());
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void showNewsNotification(PluginCall call) {
        final Context appContext = getContext().getApplicationContext();
        final int notifId = call.getInt("id", 20001);
        final String title = call.getString("title", "");
        final String summary = call.getString("summary", "");
        final String url = call.getString("url", "");
        final String coverUrl = call.getString("coverUrl", "");
        final boolean isFr = !"en".equalsIgnoreCase(call.getString("language", "fr"));
        final boolean postSummary = call.getBoolean("postSummary", true);

        new Thread(() -> {
            boolean shown = false;
            try {
                shown = BackgroundNewsJobService.postSingleNewsNotification(
                    appContext,
                    notifId,
                    title,
                    summary,
                    url,
                    coverUrl,
                    null
                );
                if (shown && postSummary) {
                    BackgroundNewsJobService.postNewsGroupSummary(appContext, isFr);
                }
            } catch (Exception e) {
                Log.w(TAG, "showNewsNotification error: " + e.getMessage());
            }
            JSObject ret = new JSObject();
            ret.put("shown", shown);
            call.resolve(ret);
        }, "ShowNewsNotifWorker").start();
    }
}
