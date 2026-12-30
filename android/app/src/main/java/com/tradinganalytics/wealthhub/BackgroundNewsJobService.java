package com.tradinganalytics.wealthhub;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobParameters;
import android.app.job.JobService;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.os.Build;
import android.util.Log;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.text.ParseException;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Date;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TimeZone;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Native Android JobService that periodically checks financial RSS news feeds
 * even when the app is completely closed, swiped away, or after device reboot.
 * Posts new alerts matching the user's favorite assets into the dedicated
 * "news_alerts" channel & "trading_news_alerts" notification group.
 */
public class BackgroundNewsJobService extends JobService {

    public static final int JOB_ID = 41001;
    public static final String PREFS_NAME = "trading_bg_alerts_v1";
    public static final String KEY_ENABLED = "enabled";
    public static final String KEY_NEWS_ENABLED = "news_enabled";
    public static final String KEY_LANGUAGE = "language";
    public static final String KEY_RULES = "favorite_rules";
    public static final String KEY_SOURCE_RULES = "source_rules";
    public static final String KEY_SEEN_KEYS = "seen_keys";
    public static final String KEY_SEEN_TOKENS = "seen_tokens";
    public static final String KEY_IN_FOREGROUND = "app_in_foreground";

    private static final String TAG = "BgNewsJobService";
    private static final String CHANNEL_NEWS_ID = "news_alerts";
    private static final String GROUP_NEWS = "trading_news_alerts";
    private static final int NEWS_ID_BASE = 20000;
    private static final int NEWS_ID_SPAN = 4999;
    private static final int NEWS_SUMMARY_ID = 29999;
    private static final int MAX_ALERTS_PER_RUN = 3;
    private static final int MAX_SEEN_KEYS = 1200;
    private static final int MAX_TOKEN_ENTRIES = 250;
    private static final long MAX_ARTICLE_AGE_MS = 6L * 3600_000L;
    private static final long TOKEN_TTL_MS = 48L * 3600_000L;

    private static final Pattern ITEM_PATTERN = Pattern.compile("<item[\\s\\S]*?</item>", Pattern.CASE_INSENSITIVE);
    private static final Pattern TAG_HTML_PATTERN = Pattern.compile("<[^>]*>");
    private static final Pattern NON_ALNUM_PATTERN = Pattern.compile("[^a-z0-9]+");
    private static final Pattern TRAILING_PUB_PATTERN = Pattern.compile("\\s+[–—-]\\s+[^–—-]{2,35}$");
    private static final Pattern QUOTE_SPAM_PATTERN = Pattern.compile(
        "cours action .* cotation bourse|stock price today|live quote|cotation en direct",
        Pattern.CASE_INSENSITIVE
    );

    private static final Set<String> STOP_WORDS = new HashSet<>(Arrays.asList(
        "les", "des", "une", "sur", "pour", "par", "avec", "dans", "plus", "son", "ses", "aux",
        "est", "sont", "qui", "que", "mais", "pas", "chez", "apres", "avant", "entre", "vers",
        "the", "and", "for", "with", "from", "that", "this", "into", "over", "after", "amid"
    ));

    private static final String[] DATE_FORMATS = new String[] {
        "EEE, dd MMM yyyy HH:mm:ss Z",
        "EEE, d MMM yyyy HH:mm:ss Z",
        "EEE, dd MMM yyyy HH:mm:ss zzz",
        "EEE, d MMM yyyy HH:mm:ss zzz",
        "yyyy-MM-dd'T'HH:mm:ss'Z'",
        "yyyy-MM-dd'T'HH:mm:ssXXX",
        "yyyy-MM-dd HH:mm:ss"
    };

    private volatile boolean cancelled = false;
    private Thread workerThread = null;

    @Override
    public boolean onStartJob(JobParameters params) {
        cancelled = false;
        final Context appContext = getApplicationContext();
        workerThread = new Thread(() -> {
            try {
                runCheck(appContext);
            } catch (Exception e) {
                Log.w(TAG, "Background news check error: " + e.getMessage());
            } finally {
                jobFinished(params, false);
            }
        }, "BgNewsJobWorker");
        workerThread.start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        cancelled = true;
        if (workerThread != null) {
            workerThread.interrupt();
        }
        return true;
    }

    private void runCheck(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        boolean enabled = prefs.getBoolean(KEY_ENABLED, false);
        boolean newsEnabled = prefs.getBoolean(KEY_NEWS_ENABLED, true);
        if (!enabled || !newsEnabled) return;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ActivityCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
                return;
            }
        }

        String lang = prefs.getString(KEY_LANGUAGE, "fr");
        if (lang == null || (!lang.equals("en") && !lang.equals("fr"))) lang = "fr";
        boolean isFr = lang.equals("fr");

        List<FavoriteRule> rules = loadFavoriteRules(prefs);
        List<SourceRule> sourceRules = loadSourceRules(prefs);
        if (rules.isEmpty() && sourceRules.isEmpty()) return;

        long now = System.currentTimeMillis();
        Set<String> seenKeys = loadSeenKeys(prefs);
        List<TokenEntry> seenTokens = loadSeenTokens(prefs, now);

        String[][] feeds = getFeeds(isFr);
        List<ParsedMatch> matches = new ArrayList<>();
        Set<String> batchSeenTitles = new HashSet<>();
        boolean isFirstSeed = seenKeys.isEmpty();

        for (String[] feed : feeds) {
            if (cancelled) break;
            String source = feed[0];
            String url = feed[1];
            boolean isAggregator = "1".equals(feed[2]);

            String xml = fetchText(url);
            if (xml == null || xml.isEmpty()) continue;

            Matcher matcher = ITEM_PATTERN.matcher(xml);
            int inspected = 0;
            while (matcher.find() && inspected < 45 && !cancelled) {
                inspected++;
                String block = matcher.group();
                String rawTitle = extractXmlTag(block, "title");
                String sourceTag = extractXmlTag(block, "source");
                String displaySource = !sourceTag.isEmpty() ? sourceTag : source;
                String title = rawTitle
                    .replaceFirst("(?i)^FinancialJuice:\\s*", "")
                    .replaceFirst("(?i)\\s*-\\s*Google (?:Actualités|News)$", "")
                    .trim();
                if (isAggregator && !sourceTag.isEmpty() && title.endsWith(" - " + sourceTag)) {
                    title = title.substring(0, title.length() - (" - " + sourceTag).length()).trim();
                }
                if (title.isEmpty() || QUOTE_SPAM_PATTERN.matcher(title).find()) continue;

                String link = extractXmlTag(block, "link");
                String pubRaw = extractXmlTag(block, "pubDate");
                long pubMs = parseDateMs(pubRaw);
                if (pubMs <= 0 || now - pubMs > MAX_ARTICLE_AGE_MS || pubMs - now > 2 * 60_000L) {
                    continue;
                }

                String titleKey = canonicalTitleKey(title);
                if (titleKey.isEmpty()) continue;
                String urlKey = canonicalUrlKey(link);

                String tKey = "t:" + titleKey;
                boolean alreadySeen = seenKeys.contains(tKey)
                    || (!urlKey.isEmpty() && seenKeys.contains(urlKey))
                    || batchSeenTitles.contains(titleKey);

                seenKeys.add(tKey);
                if (!urlKey.isEmpty()) seenKeys.add(urlKey);
                batchSeenTitles.add(titleKey);

                if (isFirstSeed) {
                    Set<String> seedTokens = tokenizeTitle(title);
                    if (seedTokens.size() >= 4) {
                        seenTokens.add(new TokenEntry(seedTokens, now));
                    }
                    continue;
                }

                if (alreadySeen) continue;

                Set<String> tokens = tokenizeTitle(title);
                if (isNearDuplicate(tokens, seenTokens, now)) continue;

                String summary = extractXmlTag(block, "description");
                String combinedNorm = normalizeText(title + " " + summary);
                List<String> hits = findHits(combinedNorm, rules);
                List<String> sourceHits = findSourceHits(normalizeText(displaySource + " " + link), sourceRules);
                if (!hits.isEmpty() || !sourceHits.isEmpty()) {
                    if (tokens.size() >= 4) {
                        seenTokens.add(new TokenEntry(tokens, now));
                    }
                    List<String> labels = !hits.isEmpty() ? hits : sourceHits;
                    matches.add(new ParsedMatch(titleKey, title, displaySource, link, labels, pubMs));
                }
            }
        }

        // Persist updated dedup sets immediately so foreground JS won't duplicate these alerts
        saveSeenKeys(prefs, seenKeys);
        saveSeenTokens(prefs, seenTokens, now);

        // Never pop up notifications while the app is open in the foreground
        if (prefs.getBoolean(KEY_IN_FOREGROUND, false)) return;

        if (isFirstSeed || matches.isEmpty() || cancelled) return;

        java.util.Collections.sort(matches, (a, b) -> Long.compare(b.pubMs, a.pubMs));
        int count = Math.min(MAX_ALERTS_PER_RUN, matches.size());

        ensureNewsChannel(context);
        NotificationManagerCompat nm = NotificationManagerCompat.from(context);
        int statusIcon = R.drawable.ic_stat_bell;
        Bitmap largeIcon = BitmapFactory.decodeResource(context.getResources(), R.drawable.ic_notif_bell);
        int accentColor = Color.parseColor("#EF4444");
        String summaryLabel = isFr ? "Actualités favoris" : "Favorite News";

        for (int i = 0; i < count; i++) {
            ParsedMatch m = matches.get(i);
            StringBuilder hitLabel = new StringBuilder();
            for (int h = 0; h < Math.min(2, m.hits.size()); h++) {
                if (h > 0) hitLabel.append(" · ");
                hitLabel.append(m.hits.get(h));
            }
            String notifTitle = "📰 " + hitLabel + " — " + (m.source.isEmpty() ? (isFr ? "Actualité" : "News") : m.source);
            int notifId = NEWS_ID_BASE + (hashString(m.titleKey) % NEWS_ID_SPAN);

            PendingIntent contentIntent = buildLaunchIntent(context, notifId);
            NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_NEWS_ID)
                .setSmallIcon(statusIcon)
                .setColor(accentColor)
                .setContentTitle(notifTitle)
                .setContentText(m.title)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(m.title).setSummaryText(summaryLabel))
                .setSubText(summaryLabel)
                .setGroup(GROUP_NEWS)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
                .setAutoCancel(true)
                .setOnlyAlertOnce(true)
                .setContentIntent(contentIntent);
            if (largeIcon != null) {
                builder.setLargeIcon(largeIcon);
            }

            try {
                nm.notify(notifId, builder.build());
            } catch (SecurityException se) {
                Log.w(TAG, "Notification permission missing: " + se.getMessage());
                return;
            }
        }

        // Group summary keeps Favorite News cleanly separated from Macro Calendar alerts in One UI / Android
        NotificationCompat.Builder summaryBuilder = new NotificationCompat.Builder(context, CHANNEL_NEWS_ID)
            .setSmallIcon(statusIcon)
            .setColor(accentColor)
            .setContentTitle(isFr ? "📰 Actualités favoris" : "📰 Favorite News")
            .setContentText(isFr ? "Actualités récentes liées à vos favoris" : "Latest news matching your favorites")
            .setSubText(isFr ? "Actualités" : "News")
            .setGroup(GROUP_NEWS)
            .setGroupSummary(true)
            .setAutoCancel(true)
            .setOnlyAlertOnce(true)
            .setContentIntent(buildLaunchIntent(context, NEWS_SUMMARY_ID));
        if (largeIcon != null) {
            summaryBuilder.setLargeIcon(largeIcon);
        }

        try {
            nm.notify(NEWS_SUMMARY_ID, summaryBuilder.build());
        } catch (SecurityException se) {
            Log.w(TAG, "Summary notification permission missing: " + se.getMessage());
        }
    }

    private PendingIntent buildLaunchIntent(Context context, int requestCode) {
        Intent launch = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        if (launch == null) {
            launch = new Intent(context, MainActivity.class);
        }
        launch.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getActivity(context, requestCode, launch, flags);
    }

    private void ensureNewsChannel(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager == null) return;
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_NEWS_ID,
                "Actualités Favoris",
                NotificationManager.IMPORTANCE_HIGH
            );
            channel.setDescription("Alertes en direct pour les actualités liées à vos actifs favoris.");
            channel.enableVibration(true);
            manager.createNotificationChannel(channel);
        }
    }

    private String[][] getFeeds(boolean isFr) {
        if (isFr) {
            return new String[][] {
                { "Google Actualités Marchés", "https://news.google.com/rss/search?q=(bourse+OR+nasdaq+OR+cac40+OR+bitcoin+OR+forex+OR+or+OR+p%C3%A9trole+OR+fed+OR+bce+OR+trump)+when:6h&hl=fr&gl=FR&ceid=FR:fr", "1" },
                { "Yahoo Finance FR", "https://news.google.com/rss/search?q=site:fr.finance.yahoo.com+(bourse+OR+march%C3%A9s+OR+bitcoin+OR+forex+OR+cac+OR+or)+when:1d&hl=fr&gl=FR&ceid=FR:fr", "1" },
                { "MSN Finance FR", "https://news.google.com/rss/search?q=site:msn.com+(bourse+OR+finance+OR+march%C3%A9s+OR+%C3%A9conomie+OR+bitcoin+OR+forex)+when:2d&hl=fr&gl=FR&ceid=FR:fr", "1" },
                { "Investing.com FR", "https://fr.investing.com/rss/news.rss", "0" },
                { "Cointelegraph FR", "https://fr.cointelegraph.com/rss", "0" },
                { "Cryptoast", "https://cryptoast.fr/feed/", "0" },
            };
        }
        return new String[][] {
            { "Yahoo Finance", "https://finance.yahoo.com/news/rssindex", "0" },
            { "MSN Money", "https://news.google.com/rss/search?q=site:msn.com/en-us/money+(stocks+OR+markets+OR+fed+OR+forex+OR+bitcoin)+when:2d&hl=en-US&gl=US&ceid=US:en", "1" },
            { "Google Finance", "https://news.google.com/rss/search?q=(stock+market+OR+forex+OR+bitcoin+OR+fed+OR+nasdaq)+when:6h&hl=en-US&gl=US&ceid=US:en", "1" },
            { "CNBC", "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100003114", "0" },
            { "Investing.com", "https://www.investing.com/rss/news.rss", "0" },
            { "Cointelegraph", "https://cointelegraph.com/rss", "0" },
        };
    }

    private String fetchText(String urlStr) {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(urlStr);
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(6500);
            conn.setReadTimeout(7500);
            conn.setRequestProperty("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36");
            conn.setRequestProperty("Accept", "application/rss+xml, application/xml, text/xml, */*");
            int code = conn.getResponseCode();
            if (code < 200 || code >= 300) return null;
            BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            String line;
            int totalChars = 0;
            while ((line = reader.readLine()) != null && totalChars < 350_000) {
                sb.append(line).append('\n');
                totalChars += line.length();
            }
            reader.close();
            return sb.toString();
        } catch (Exception e) {
            return null;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private static String extractXmlTag(String block, String tag) {
        Pattern p = Pattern.compile("<" + tag + "[^>]*>([\\s\\S]*?)</" + tag + ">", Pattern.CASE_INSENSITIVE);
        Matcher m = p.matcher(block);
        if (!m.find()) return "";
        String val = m.group(1);
        val = val.replaceAll("<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>", "$1");
        val = val
            .replace("&amp;", "&")
            .replace("&lt;", "<")
            .replace("&gt;", ">")
            .replace("&quot;", "\"")
            .replace("&#39;", "'")
            .replace("&apos;", "'");
        val = TAG_HTML_PATTERN.matcher(val).replaceAll(" ");
        return val.replaceAll("\\s+", " ").trim();
    }

    private static long parseDateMs(String raw) {
        if (raw == null || raw.trim().isEmpty()) return 0L;
        String s = raw.trim();
        for (String fmt : DATE_FORMATS) {
            try {
                SimpleDateFormat sdf = new SimpleDateFormat(fmt, Locale.US);
                sdf.setLenient(true);
                if (fmt.contains("'Z'") || fmt.endsWith("ss")) {
                    sdf.setTimeZone(TimeZone.getTimeZone("UTC"));
                }
                Date d = sdf.parse(s);
                if (d != null) return d.getTime();
            } catch (ParseException ignored) {
                // try next format
            }
        }
        return 0L;
    }

    private static String stripAccents(String input) {
        if (input == null) return "";
        String norm = Normalizer.normalize(input, Normalizer.Form.NFD);
        return norm.replaceAll("\\p{InCombiningDiacriticalMarks}+", "");
    }

    private static String normalizeText(String input) {
        if (input == null) return "  ";
        String cleaned = input.replace('\u2019', '\'').replace('\u2018', '\'');
        return " " + stripAccents(cleaned).toLowerCase(Locale.US) + " ";
    }

    private static String canonicalTitleKey(String rawTitle) {
        String cleaned = TRAILING_PUB_PATTERN.matcher(rawTitle == null ? "" : rawTitle).replaceAll("");
        cleaned = stripAccents(cleaned).toLowerCase(Locale.US);
        cleaned = NON_ALNUM_PATTERN.matcher(cleaned).replaceAll(" ").trim();
        return cleaned.length() > 80 ? cleaned.substring(0, 80) : cleaned;
    }

    private static String canonicalUrlKey(String rawUrl) {
        if (rawUrl == null || rawUrl.trim().isEmpty()) return "";
        try {
            URL u = new URL(rawUrl.trim());
            String host = u.getHost().toLowerCase(Locale.US).replaceFirst("^www\\.", "");
            if (host.contains("news.google.")) return "";
            String path = u.getPath().replaceAll("/+$", "").toLowerCase(Locale.US);
            if (host.isEmpty() || path.isEmpty()) return "";
            return "url:" + host + path;
        } catch (Exception e) {
            return "";
        }
    }

    private static Set<String> tokenizeTitle(String rawTitle) {
        String key = canonicalTitleKey(rawTitle);
        Set<String> tokens = new HashSet<>();
        for (String w : key.split("\\s+")) {
            if (w.length() >= 3 && !STOP_WORDS.contains(w)) {
                tokens.add(w);
            }
        }
        return tokens;
    }

    private static boolean isNearDuplicate(Set<String> candidate, List<TokenEntry> existing, long now) {
        if (candidate.size() < 4) return false;
        for (int i = existing.size() - 1; i >= 0; i--) {
            TokenEntry entry = existing.get(i);
            if (now - entry.sentAt > TOKEN_TTL_MS) continue;
            int minLen = Math.min(candidate.size(), entry.tokens.size());
            if (minLen < 4) continue;
            int overlap = 0;
            for (String tok : candidate) {
                if (entry.tokens.contains(tok)) overlap++;
            }
            if ((double) overlap / minLen >= 0.78) return true;
        }
        return false;
    }

    private static List<String> findHits(String normText, List<FavoriteRule> rules) {
        List<String> hits = new ArrayList<>();
        for (FavoriteRule rule : rules) {
            boolean matched = false;
            for (String kw : rule.keywords) {
                if (kw.isEmpty()) continue;
                if (kw.length() <= 4 && kw.matches("^[a-z0-9]+$")) {
                    if (Pattern.compile("\\b" + Pattern.quote(kw) + "\\b").matcher(normText).find()) {
                        matched = true;
                        break;
                    }
                } else if (normText.contains(kw)) {
                    matched = true;
                    break;
                }
            }
            if (matched) hits.add(rule.symbol);
        }
        return hits;
    }

    private static List<String> findSourceHits(String normSourceText, List<SourceRule> sourceRules) {
        List<String> hits = new ArrayList<>();
        for (SourceRule rule : sourceRules) {
            for (String pattern : rule.patterns) {
                if (!pattern.isEmpty() && normSourceText.contains(pattern)) {
                    hits.add(rule.label);
                    break;
                }
            }
        }
        return hits;
    }

    private static List<SourceRule> loadSourceRules(SharedPreferences prefs) {
        List<SourceRule> list = new ArrayList<>();
        try {
            JSONArray arr = new JSONArray(prefs.getString(KEY_SOURCE_RULES, "[]"));
            for (int i = 0; i < arr.length(); i++) {
                JSONObject obj = arr.optJSONObject(i);
                if (obj == null) continue;
                String label = obj.optString("label", "").trim();
                JSONArray patArr = obj.optJSONArray("patterns");
                if (label.isEmpty() || patArr == null) continue;
                List<String> patterns = new ArrayList<>();
                for (int j = 0; j < patArr.length(); j++) {
                    String p = patArr.optString(j, "").trim().toLowerCase(Locale.US);
                    if (p.length() >= 2) patterns.add(p);
                }
                if (!patterns.isEmpty()) list.add(new SourceRule(label, patterns));
            }
        } catch (Exception ignored) {
            // return partial list
        }
        return list;
    }

    private static int hashString(String input) {
        int h = (int) 2166136261L;
        for (int i = 0; i < input.length(); i++) {
            h ^= input.charAt(i);
            h *= 16777619;
        }
        return Math.abs(h);
    }

    private static List<FavoriteRule> loadFavoriteRules(SharedPreferences prefs) {
        List<FavoriteRule> list = new ArrayList<>();
        try {
            JSONArray arr = new JSONArray(prefs.getString(KEY_RULES, "[]"));
            for (int i = 0; i < arr.length(); i++) {
                JSONObject obj = arr.optJSONObject(i);
                if (obj == null) continue;
                String symbol = obj.optString("symbol", "").trim();
                JSONArray kwArr = obj.optJSONArray("keywords");
                if (symbol.isEmpty() || kwArr == null) continue;
                List<String> kws = new ArrayList<>();
                for (int j = 0; j < kwArr.length(); j++) {
                    String kw = kwArr.optString(j, "").trim().toLowerCase(Locale.US);
                    if (kw.length() >= 2) kws.add(kw);
                }
                if (!kws.isEmpty()) list.add(new FavoriteRule(symbol, kws));
            }
        } catch (Exception ignored) {
            // return partial list
        }
        return list;
    }

    public static Set<String> loadSeenKeys(SharedPreferences prefs) {
        Set<String> set = new LinkedHashSet<>();
        try {
            JSONArray arr = new JSONArray(prefs.getString(KEY_SEEN_KEYS, "[]"));
            for (int i = 0; i < arr.length(); i++) {
                String k = arr.optString(i, "").trim();
                if (!k.isEmpty()) set.add(k);
            }
        } catch (Exception ignored) {
            // empty
        }
        return set;
    }

    public static void saveSeenKeys(SharedPreferences prefs, Set<String> keys) {
        List<String> list = new ArrayList<>(keys);
        if (list.size() > MAX_SEEN_KEYS) {
            list = list.subList(list.size() - MAX_SEEN_KEYS, list.size());
        }
        JSONArray arr = new JSONArray();
        for (String k : list) arr.put(k);
        prefs.edit().putString(KEY_SEEN_KEYS, arr.toString()).apply();
    }

    public static List<TokenEntry> loadSeenTokens(SharedPreferences prefs, long now) {
        List<TokenEntry> list = new ArrayList<>();
        try {
            JSONArray arr = new JSONArray(prefs.getString(KEY_SEEN_TOKENS, "[]"));
            for (int i = 0; i < arr.length(); i++) {
                JSONObject obj = arr.optJSONObject(i);
                if (obj == null) continue;
                long sentAt = obj.optLong("sentAt", 0L);
                if (now - sentAt > TOKEN_TTL_MS) continue;
                JSONArray toks = obj.optJSONArray("tokens");
                if (toks == null) continue;
                Set<String> set = new HashSet<>();
                for (int j = 0; j < toks.length(); j++) {
                    String t = toks.optString(j, "").trim();
                    if (!t.isEmpty()) set.add(t);
                }
                if (set.size() >= 4) list.add(new TokenEntry(set, sentAt));
            }
        } catch (Exception ignored) {
            // empty
        }
        return list;
    }

    public static void saveSeenTokens(SharedPreferences prefs, List<TokenEntry> entries, long now) {
        List<TokenEntry> valid = new ArrayList<>();
        for (TokenEntry e : entries) {
            if (now - e.sentAt <= TOKEN_TTL_MS && e.tokens.size() >= 4) {
                valid.add(e);
            }
        }
        if (valid.size() > MAX_TOKEN_ENTRIES) {
            valid = valid.subList(valid.size() - MAX_TOKEN_ENTRIES, valid.size());
        }
        JSONArray arr = new JSONArray();
        for (TokenEntry e : valid) {
            try {
                JSONObject obj = new JSONObject();
                obj.put("sentAt", e.sentAt);
                JSONArray toks = new JSONArray();
                for (String t : e.tokens) toks.put(t);
                obj.put("tokens", toks);
                arr.put(obj);
            } catch (Exception ignored) {
                // skip
            }
        }
        prefs.edit().putString(KEY_SEEN_TOKENS, arr.toString()).apply();
    }

    private static final class FavoriteRule {
        final String symbol;
        final List<String> keywords;
        FavoriteRule(String symbol, List<String> keywords) {
            this.symbol = symbol;
            this.keywords = keywords;
        }
    }

    private static final class SourceRule {
        final String label;
        final List<String> patterns;
        SourceRule(String label, List<String> patterns) {
            this.label = label;
            this.patterns = patterns;
        }
    }

    public static final class TokenEntry {
        public final Set<String> tokens;
        public final long sentAt;
        public TokenEntry(Set<String> tokens, long sentAt) {
            this.tokens = tokens;
            this.sentAt = sentAt;
        }
    }

    private static final class ParsedMatch {
        final String titleKey;
        final String title;
        final String source;
        final String url;
        final List<String> hits;
        final long pubMs;
        ParsedMatch(String titleKey, String title, String source, String url, List<String> hits, long pubMs) {
            this.titleKey = titleKey;
            this.title = title;
            this.source = source;
            this.url = url;
            this.hits = hits;
            this.pubMs = pubMs;
        }
    }
}
