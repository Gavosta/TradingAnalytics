import type { Express } from "express";
import fs from "fs";

const FF_DISK_CACHE_PATH = "/tmp/ff_calendar_cache.json";
let cachedFFEvents: any[] | null = null;
let lastFFFetchTime = 0;
let ffCooldownUntil = 0;

try {
  if (fs.existsSync(FF_DISK_CACHE_PATH)) {
    const raw = JSON.parse(fs.readFileSync(FF_DISK_CACHE_PATH, "utf8"));
    if (
      Array.isArray(raw?.events) &&
      raw.events.length > 0 &&
      Date.now() - Number(raw.savedAt || 0) < 48 * 3600_000
    ) {
      cachedFFEvents = raw.events;
      lastFFFetchTime = Number(raw.savedAt || 0);
    }
  }
} catch {
  // ignore corrupted disk cache
}

let cachedTVEvents: any[] | null = null;
let lastTVFetchTime = 0;

let cachedMergedCalendar: { source: string; syncedAt: string; events: any[] } | null = null;
let lastMergedTime = 0;

function formatTVValue(val: number | null | undefined, unit?: string, scale?: string): string {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return "";
  const num = Number(val);
  let formatted =
    Math.abs(num) >= 100
      ? num.toFixed(1).replace(/\.0$/, "")
      : Number.isInteger(num)
      ? String(num)
      : num.toFixed(2).replace(/0$/, "");
  if (scale && !formatted.endsWith(scale)) formatted += scale;
  if (unit && !formatted.endsWith(unit)) {
    formatted += unit === "%" ? "%" : ` ${unit}`;
  }
  return formatted;
}

function normalizeTitleTokens(title: string): string[] {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(
      (w) =>
        w.length > 2 &&
        !["the", "and", "for", "mom", "yoy", "qoq", "index", "rate", "prelim", "final", "flash"].includes(w)
    );
}

function tvCountryToCurrency(ev: any): string {
  if (ev.currency && typeof ev.currency === "string") return ev.currency.toUpperCase();
  const map: Record<string, string> = {
    US: "USD",
    EU: "EUR",
    DE: "EUR",
    FR: "EUR",
    IT: "EUR",
    ES: "EUR",
    GB: "GBP",
    JP: "JPY",
    CA: "CAD",
    AU: "AUD",
    NZ: "NZD",
    CH: "CHF",
    CN: "CNY",
  };
  return map[String(ev.country || "").toUpperCase()] || String(ev.country || "USD").toUpperCase();
}

function mapTVEventToFF(ev: any): any {
  const currency = tvCountryToCurrency(ev);
  const imp = Number(ev.importance);
  const impact = imp >= 1 ? "High" : imp === 0 ? "Medium" : "Low";
  const unit = typeof ev.unit === "string" ? ev.unit : "";
  const scale = typeof ev.scale === "string" ? ev.scale : "";
  return {
    title: String(ev.title || "").trim(),
    country: currency,
    date: String(ev.date || ""),
    impact,
    forecast: formatTVValue(ev.forecast, unit, scale),
    previous: formatTVValue(ev.previous, unit, scale),
    actual: formatTVValue(ev.actual, unit, scale),
    sourceProvider: "tradingview",
  };
}

export function registerCalendarRoutes(app: Express): void {
  // Economic calendar endpoint aggregating official Forex Factory feed + TradingView live actuals/future weeks
  app.get("/api/economic-calendar", async (req, res) => {
    const now = Date.now();
    const forceRefresh = req.query.refresh === "1" || req.query.refresh === "true";

    if (
      !forceRefresh &&
      cachedMergedCalendar &&
      now - lastMergedTime < 20_000 &&
      cachedMergedCalendar.events.length > 0
    ) {
      return res.json({
        source: cachedMergedCalendar.source,
        syncedAt: cachedMergedCalendar.syncedAt,
        events: cachedMergedCalendar.events,
        cached: true,
      });
    }

    const ffStaleThreshold = forceRefresh ? 5 * 60_000 : 15 * 60_000;
    if ((!cachedFFEvents || now - lastFFFetchTime >= ffStaleThreshold) && now >= ffCooldownUntil) {
      const ffUrls = [
        "https://nfs.faireconomy.media/ff_calendar_thisweek.json",
        "https://nfs.faireconomy.media/ff_calendar_nextweek.json",
      ];
      const combinedFF: any[] = [];
      let rateLimited = false;
      let retryAfterMs = 5 * 60_000;

      for (let i = 0; i < ffUrls.length; i++) {
        const url = ffUrls[i];
        if (i > 0) {
          await new Promise((resolve) => setTimeout(resolve, 350));
        }
        try {
          const fetchRes = await fetch(url, {
            headers: {
              "User-Agent":
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
              Accept: "application/json, text/plain, */*",
            },
            signal:
              typeof AbortSignal !== "undefined" && "timeout" in AbortSignal
                ? AbortSignal.timeout(5000)
                : undefined,
          });
          if (fetchRes.status === 429) {
            rateLimited = true;
            const retryHeader = Number(fetchRes.headers.get("retry-after"));
            if (!Number.isNaN(retryHeader) && retryHeader > 0) {
              retryAfterMs = Math.min(retryHeader * 1000, 15 * 60_000);
            }
            break;
          }
          if (fetchRes.ok) {
            const contentType = fetchRes.headers.get("content-type") || "";
            if (contentType.includes("json") || contentType.includes("text/plain")) {
              const json = await fetchRes.json();
              if (Array.isArray(json) && json.length > 0) {
                combinedFF.push(...json);
              }
            }
          }
        } catch {
          // ignore network timeout for optional nextweek
        }
      }

      if (rateLimited) {
        ffCooldownUntil = now + retryAfterMs;
      }

      if (combinedFF.length > 0) {
        cachedFFEvents = combinedFF;
        lastFFFetchTime = now;
        try {
          fs.writeFileSync(FF_DISK_CACHE_PATH, JSON.stringify({ savedAt: now, events: combinedFF }));
        } catch {
          // ignore disk write issues
        }
      }
    }

    if (forceRefresh || !cachedTVEvents || now - lastTVFetchTime >= 2 * 60_000) {
      try {
        const fromDate = new Date(now - 7 * 24 * 3600_000).toISOString();
        const toDate = new Date(now + 35 * 24 * 3600_000).toISOString();
        const tvUrl = `https://economic-calendar.tradingview.com/events?from=${encodeURIComponent(
          fromDate
        )}&to=${encodeURIComponent(toDate)}&countries=US,EU,DE,FR,GB,JP,CA,AU,NZ,CH,CN`;
        const tvRes = await fetch(tvUrl, {
          headers: {
            Origin: "https://www.tradingview.com",
            Referer: "https://www.tradingview.com/",
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
            Accept: "application/json",
          },
          signal:
            typeof AbortSignal !== "undefined" && "timeout" in AbortSignal
              ? AbortSignal.timeout(6000)
              : undefined,
        });
        if (tvRes.ok) {
          const tvJson: any = await tvRes.json();
          if (Array.isArray(tvJson?.result) && tvJson.result.length > 0) {
            cachedTVEvents = tvJson.result;
            lastTVFetchTime = now;
          }
        }
      } catch (err: any) {
        console.warn("TradingView economic calendar fetch notice:", err?.message || err);
      }
    }

    const tvMapped = (cachedTVEvents || []).map(mapTVEventToFF);
    let mergedEvents: any[] = [];
    let sourceLabel = "synchronized_macro_engine";

    if (cachedFFEvents && cachedFFEvents.length > 0) {
      let ffMaxMs = -Infinity;

      const enrichedFF = cachedFFEvents.map((ffEvt) => {
        const ffTimeMs = new Date(ffEvt.date).getTime();
        if (!Number.isNaN(ffTimeMs) && ffTimeMs > ffMaxMs) {
          ffMaxMs = ffTimeMs;
        }

        const ffCurr = String(ffEvt.country || "").toUpperCase();
        const ffTokens = normalizeTitleTokens(String(ffEvt.title || ""));
        let matchedActual = ffEvt.actual ? String(ffEvt.actual) : "";

        if (!matchedActual && tvMapped.length > 0 && !Number.isNaN(ffTimeMs)) {
          const titleLower = String(ffEvt.title || "").toLowerCase();
          const parseNum = (s: string) => {
            const n = parseFloat(String(s || "").replace(/[^0-9.-]/g, ""));
            return Number.isFinite(n) ? n : null;
          };
          const ffPrevNum = parseNum(ffEvt.previous);
          const ffFcNum = parseNum(ffEvt.forecast);

          // Skip matching for reports/speeches that don't have a single scalar actual value
          const skipScalarMatch =
            titleLower.includes("speaks") ||
            titleLower.includes("minutes") ||
            titleLower.includes("summary of opinions") ||
            titleLower.includes("statistical bulletin") ||
            titleLower.includes("bank holiday");

          if (!skipScalarMatch) {
            const expandAliases = (raw: string): string[] => {
              const s = raw.toLowerCase();
              const extra: string[] = [];
              if (s.includes("crude oil inventories")) extra.push("crude", "oil", "stocks", "change");
              if (s.includes("natural gas storage")) extra.push("natural", "gas", "stocks", "change");
              if (s.includes("unemployment claims")) extra.push("initial", "jobless", "claims");
              if (s.includes("wholesale inventories")) extra.push("wholesale", "inventories");
              if (s.includes("goods trade balance")) extra.push("goods", "trade", "balance");
              return Array.from(new Set([...normalizeTitleTokens(s), ...extra]));
            };

            const DISQUALIFIERS = new Set([
              "cushing", "continuing", "4-week", "imports", "exports", "refinery",
              "utilization", "distillate", "gasoline", "heating", "ethanol", "runs",
              "production", "usda", "beef", "corn", "soybean", "pork", "wheat", "cotton",
              "auction", "bill", "next", "gross", "total", "ex-food", "ex-energy",
            ]);

            const ffExpanded = expandAliases(titleLower);
            const ffPeriod = titleLower.includes("m/m")
              ? "mom"
              : titleLower.includes("y/y")
              ? "yoy"
              : titleLower.includes("q/q")
              ? "qoq"
              : "";

            let bestScore = -999;
            let bestActual = "";
            for (const tvEvt of tvMapped) {
              if (tvEvt.country !== ffCurr || !tvEvt.actual) continue;
              const tvTimeMs = new Date(tvEvt.date).getTime();
              if (Number.isNaN(tvTimeMs) || Math.abs(tvTimeMs - ffTimeMs) > 20 * 60_000) continue;

              const tvLower = tvEvt.title.toLowerCase();
              const tvTokens = normalizeTitleTokens(tvLower);
              const tvPeriod = tvLower.includes("mom")
                ? "mom"
                : tvLower.includes("yoy")
                ? "yoy"
                : tvLower.includes("qoq")
                ? "qoq"
                : "";

              if (ffPeriod && tvPeriod && ffPeriod !== tvPeriod) continue;

              // Exact token overlap
              const overlap = ffExpanded.filter((t) => tvTokens.includes(t)).length;
              if (overlap < 2 && !titleLower.includes("cpi") && !titleLower.includes("hpi")) continue;

              // Penalize sub-component qualifiers not present in FF title
              let penalty = 0;
              for (const q of DISQUALIFIERS) {
                if (tvLower.includes(q) && !titleLower.includes(q)) {
                  penalty += 6;
                }
              }

              // Bonus for close numeric previous / forecast match (handles rounding like 0.8M vs 0.828M)
              let numBonus = 0;
              const tvPrevNum = parseNum(tvEvt.previous);
              const tvFcNum = parseNum(tvEvt.forecast);
              if (ffPrevNum !== null && tvPrevNum !== null) {
                const tol = Math.max(Math.abs(ffPrevNum) * 0.08, 0.15);
                if (Math.abs(ffPrevNum - tvPrevNum) <= tol) numBonus += 4;
                else if (Math.abs(ffPrevNum - tvPrevNum) <= tol * 3) numBonus += 1;
              }
              if (ffFcNum !== null && tvFcNum !== null) {
                const tol = Math.max(Math.abs(ffFcNum) * 0.08, 0.15);
                if (Math.abs(ffFcNum - tvFcNum) <= tol) numBonus += 3;
              }

              // Explicit headline bonus for well-known FF names
              if (titleLower.includes("unemployment claims") && tvLower.includes("initial jobless claims")) {
                numBonus += 8;
              }
              if (titleLower.includes("crude oil inventories") && tvLower === "eia crude oil stocks change") {
                numBonus += 8;
              }
              if (titleLower.includes("natural gas storage") && tvLower === "eia natural gas stocks change") {
                numBonus += 8;
              }
              if (titleLower.includes("s&p/cs") && tvLower.includes("case-shiller") && tvLower.includes("20")) {
                numBonus += 8;
              }
              if (titleLower === "hpi m/m" && tvLower.includes("house price index") && tvLower.includes("mom")) {
                numBonus += 6;
              }

              const score = overlap * 2 + numBonus - penalty;
              if (score > bestScore) {
                bestScore = score;
                bestActual = tvEvt.actual;
              }
            }
            if (bestScore >= 5) {
              matchedActual = bestActual;
            }
          }
        }

        return {
          ...ffEvt,
          actual: matchedActual,
          sourceProvider: "forexfactory",
        };
      });

      const extraFutureTV = tvMapped.filter((tvEvt) => {
        const tMs = new Date(tvEvt.date).getTime();
        return !Number.isNaN(tMs) && ffMaxMs > 0 && tMs > ffMaxMs + 12 * 3600_000;
      });

      mergedEvents = [...enrichedFF, ...extraFutureTV];
      sourceLabel = "live_forex_factory";
    } else if (tvMapped.length > 0) {
      mergedEvents = tvMapped;
      sourceLabel = "live_tradingview_calendar";
    }

    if (mergedEvents.length > 0) {
      mergedEvents = mergedEvents
        .map((evt) => {
          const dt = new Date(evt.date);
          if (Number.isNaN(dt.getTime())) return null;
          return { ...evt, date: dt.toISOString() };
        })
        .filter(Boolean);
      mergedEvents.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
      const syncedAt = new Date().toISOString();
      cachedMergedCalendar = { source: sourceLabel, syncedAt, events: mergedEvents };
      lastMergedTime = now;
      return res.json({ ...cachedMergedCalendar, cached: false });
    }

    return res.json({
      source: "synchronized_macro_engine",
      syncedAt: new Date().toISOString(),
      events: [],
      cached: false,
    });
  });
}
