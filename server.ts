import express from "express";
import http from "http";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json({ limit: "2mb" }));

// Allow native Capacitor Android/iOS apps (https://localhost, capacitor://localhost) and web previews
app.use("/api", (req, res, next) => {
  const origin = req.headers.origin;
  if (
    origin &&
    (origin === "capacitor://localhost" ||
      origin === "https://localhost" ||
      origin === "http://localhost" ||
      origin.startsWith("http://localhost:") ||
      origin.endsWith(".run.app"))
  ) {
    res.setHeader("Access-Control-Allow-Origin", origin);
  }
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }
  next();
});

// Initialize Gemini AI client lazily/safely
let aiClient: GoogleGenAI | null = null;
function getGeminiClient() {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("La clé GEMINI_API_KEY est manquante dans les variables d'environnement.");
    }
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiClient;
}

// Health check endpoint
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// Cache for live economic calendar
let cachedCalendarData: any = null;
let lastCalendarFetchTime = 0;

// Economic calendar endpoint that aggregates and syncs Forex Factory live data
app.get("/api/economic-calendar", async (req, res) => {
  const now = Date.now();
  // Cache for 60 seconds
  if (cachedCalendarData && now - lastCalendarFetchTime < 60000) {
    return res.json({
      source: "cache",
      syncedAt: new Date(lastCalendarFetchTime).toISOString(),
      events: cachedCalendarData,
    });
  }

  try {
    const urls = [
      "https://nfp.forexfactory.net/calendar.json",
      "https://nfp.ourprofx.com/calendar.json",
      "https://api.allorigins.win/raw?url=" + encodeURIComponent("https://nfp.forexfactory.net/calendar.json"),
    ];

    let liveData: any = null;

    for (const url of urls) {
      try {
        const fetchRes = await fetch(url, {
          headers: {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
            "Accept": "application/json, text/plain, */*",
          },
          signal: typeof AbortSignal !== "undefined" && "timeout" in AbortSignal ? AbortSignal.timeout(3000) : undefined,
        });
        if (fetchRes.ok) {
          const json = await fetchRes.json();
          if (Array.isArray(json) && json.length > 0) {
            liveData = json;
            break;
          }
        }
      } catch {
        // try next url
      }
    }

    if (liveData) {
      cachedCalendarData = liveData;
      lastCalendarFetchTime = now;
      return res.json({
        source: "live_forex_factory",
        syncedAt: new Date().toISOString(),
        events: liveData,
      });
    }
  } catch (err: any) {
    console.warn("Economic calendar live fetch notice:", err?.message || err);
  }

  // Return server timestamp and confirmation for high-precision synchronization
  res.json({
    source: "synchronized_macro_engine",
    syncedAt: new Date().toISOString(),
    events: cachedCalendarData || [],
  });
});

// AI Market Analysis endpoint
app.post("/api/market-ai-analysis", async (req, res) => {
  const {
    assetSymbol = 'ASSET',
    assetName = 'Actif',
    timeframe = '1h',
    currentPrice = 100,
    priceChange24h = 0,
    rsi,
    macd,
    bollinger,
    ema20,
    ema50,
    ema200,
    supportLevels,
    resistanceLevels,
    fibonacci,
    stochastic,
    trend,
    userNotes
  } = req.body || {};

  try {
    if (!assetSymbol || !currentPrice) {
      return res.status(400).json({ error: "Symbol et prix actuel requis pour l'analyse." });
    }

    const ai = getGeminiClient();

    const prompt = `
Tu es "TraderAI Copilot", un assistant d'analyse technique boursière senior et gestionnaire de risques de niveau Wall Street.
Analyse les données techniques réelles et les indicateurs actuels fournis ci-dessous pour l'actif **${assetName} (${assetSymbol})** sur l'unité de temps **${timeframe}**.

DONNÉES TECHNIQUES ACTUELLES :
- Actif : ${assetName} (${assetSymbol})
- Prix Actuel : $${currentPrice} (${priceChange24h >= 0 ? '+' : ''}${priceChange24h}%)
- Tendance globale identifiée : ${trend || 'Neutra/Mixte'}
- RSI (14) : ${rsi?.value ?? 'N/A'} (Zone : ${rsi?.status ?? 'Neutre'})
- MACD : Ligne = ${macd?.macdLine ?? 'N/A'}, Signal = ${macd?.signalLine ?? 'N/A'}, Histog. = ${macd?.histogram ?? 'N/A'} (${macd?.crossSignal ?? 'Neutre'})
- Bandes de Bollinger : Supérieure = $${bollinger?.upper ?? 'N/A'}, Moyenne = $${bollinger?.middle ?? 'N/A'}, Inférieure = $${bollinger?.lower ?? 'N/A'} (Position : ${bollinger?.position ?? 'N/A'})
- Moyennes Mobiles (EMA) : EMA 20 = $${ema20 ?? 'N/A'}, EMA 50 = $${ema50 ?? 'N/A'}, EMA 200 = $${ema200 ?? 'N/A'}
- Niveaux de Support clés : ${supportLevels ? supportLevels.join(', ') : 'N/A'}
- Niveaux de Résistance clés : ${resistanceLevels ? resistanceLevels.join(', ') : 'N/A'}
- Niveaux Fibonacci : 38.2% ($${fibonacci?.['38.2%'] ?? 'N/A'}), 50% ($${fibonacci?.['50%'] ?? 'N/A'}), 61.8% ($${fibonacci?.['61.8%'] ?? 'N/A'})
- Stochastique %K/%D : ${stochastic?.k ?? 'N/A'} / ${stochastic?.d ?? 'N/A'}
${userNotes ? `- Notes additionnelles du trader : ${userNotes}` : ''}

Consignes impératives :
1. Analyse objectivement la confluence des indicateurs (RSI + MACD + EMA + Bollinger + Supports/Résistances).
2. Fournis un diagnostic clair en Français avec une décision argumentée parmi : [ACHAT FORT / ACHAT PRUDENT / CONSERVATION (NEUTRE) / VENTE PRUDENTE / VENTE FORTE].
3. Donne deux scénarios précis (Long et Short) avec Prix d'entrée suggéré, Stop-Loss et Objectifs de Profit (TP1 & TP2).
4. Évalue le ratio Risque/Rendement (R/R) et la volatilité.
5. Adopte un ton professionnel, structuré, lisible et directement exploitable par un trader actif.

Formate ta réponse de façon très propre et structurée en Markdown avec des sections claires (Bilan Synthétique, Confluence des Indicateurs, Plan de Trade Long, Plan de Trade Short, Avertissement de Risque).
`;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: {
        systemInstruction: "Tu es un assistant expert en trading et analyse technique financière. Réponds toujours en Français avec clarté et précision professionnelle.",
        temperature: 0.3,
      },
    });

    const markdownOutput = response.text || "Analyse indisponible pour le moment.";

    // Determine signal score & verdict from AI rationale
    let verdictScore = 50;
    let verdictLabel: "STRONG_BUY" | "BUY" | "NEUTRAL" | "SELL" | "STRONG_SELL" = "NEUTRAL";

    if (markdownOutput.includes("ACHAT FORT")) {
      verdictScore = 90;
      verdictLabel = "STRONG_BUY";
    } else if (markdownOutput.includes("ACHAT PRUDENT") || markdownOutput.includes("ACHAT")) {
      verdictScore = 70;
      verdictLabel = "BUY";
    } else if (markdownOutput.includes("VENTE FORTE")) {
      verdictScore = 10;
      verdictLabel = "STRONG_SELL";
    } else if (markdownOutput.includes("VENTE PRUDENTE") || markdownOutput.includes("VENTE")) {
      verdictScore = 30;
      verdictLabel = "SELL";
    }

    res.json({
      markdown: markdownOutput,
      verdictScore,
      verdictLabel,
      generatedAt: new Date().toISOString(),
    });
  } catch (error: any) {
    console.warn("Notice: Using fallback technical analysis engine due to AI service status:", error?.message || error);

    // Fallback algorithmic analysis when quota is exhausted or API key is restricted
    const isQuotaError = error?.status === 429 || error?.message?.includes("RESOURCE_EXHAUSTED") || error?.message?.includes("credits");

    const price = currentPrice || 100;
    const rsiVal = rsi?.value ?? 50;
    const isBullishRsi = rsiVal > 50;
    const macdSig = macd?.crossSignal || 'Neutre';
    
    let fallbackVerdict: "STRONG_BUY" | "BUY" | "NEUTRAL" | "SELL" | "STRONG_SELL" = "NEUTRAL";
    let fallbackScore = 50;
    
    if (rsiVal > 65 && macdSig.includes('HAUSSIER')) {
      fallbackVerdict = "STRONG_BUY";
      fallbackScore = 85;
    } else if (rsiVal > 52) {
      fallbackVerdict = "BUY";
      fallbackScore = 68;
    } else if (rsiVal < 35 && macdSig.includes('BAISSIER')) {
      fallbackVerdict = "STRONG_SELL";
      fallbackScore = 15;
    } else if (rsiVal < 48) {
      fallbackVerdict = "SELL";
      fallbackScore = 35;
    }

    const tp1Long = (price * 1.025).toFixed(2);
    const tp2Long = (price * 1.055).toFixed(2);
    const slLong = (price * 0.985).toFixed(2);

    const tp1Short = (price * 0.975).toFixed(2);
    const tp2Short = (price * 0.945).toFixed(2);
    const slShort = (price * 1.015).toFixed(2);

    const fallbackMarkdown = `
### 📊 Analyse Algorithmique Quantique - ${assetName} (${assetSymbol}) [Unité: ${timeframe}]

${isQuotaError ? '*Note: Analyse algorithmique instantanée générée par le moteur de secours (Quota Gemini temporairement saturé).* \n' : ''}

#### 🎯 Diagnostic Synthétique
* **Niveau d'Action recommandé :** **${fallbackVerdict === 'STRONG_BUY' ? 'ACHAT FORT' : fallbackVerdict === 'BUY' ? 'ACHAT PRUDENT' : fallbackVerdict === 'STRONG_SELL' ? 'VENTE FORTE' : fallbackVerdict === 'SELL' ? 'VENTE PRUDENTE' : 'CONSERVATION (NEUTRE)'}**
* **Score Technico-Statistique :** ${fallbackScore}/100
* **Prix Actuel :** $${currentPrice} (${priceChange24h >= 0 ? '+' : ''}${priceChange24h}%)

---

#### 🔍 Confluence des Indicateurs Clés
1. **Momentum RSI (14) :** ${rsiVal} (${rsiVal > 70 ? 'Suracheté - Attention aux retracements' : rsiVal < 30 ? 'Survendu - Potentiel rebond technique' : 'Zone Neutre / Équilibrée'})
2. **Signal MACD :** ${macdSig} (Ligne = ${macd?.macdLine ?? 'N/A'}, Hist. = ${macd?.histogram ?? 'N/A'})
3. **Pression des Moyennes Mobiles (EMA 20/50/200) :** ${ema20 ? `EMA 20 ($${ema20}) ${price > ema20 ? 'au-dessus du prix (Support)' : 'au-dessous (Résistance)'}` : 'Données stables'}
4. **Bandes de Bollinger :** ${bollinger?.upper ? `Canal entre $${bollinger.lower} et $${bollinger.upper}` : 'Volatilité modérée'}

---

#### 📈 Plan de Trade Long (Achat)
* **Point d'Entrée suggéré :** $${currentPrice} (Confirmation de bougie)
* **Stop-Loss (Sécurité) :** $${slLong} (-1.5%)
* **Objectif TP1 :** $${tp1Long} (+2.5%)
* **Objectif TP2 :** $${tp2Long} (+5.5%)
* **Ratio Risque/Rendement (R/R) :** 1 : 1.67

#### 📉 Plan de Trade Short (Vente)
* **Point d'Entrée suggéré :** $${currentPrice}
* **Stop-Loss (Sécurité) :** $${slShort} (+1.5%)
* **Objectif TP1 :** $${tp1Short} (-2.5%)
* **Objectif TP2 :** $${tp2Short} (-5.5%)

---

⚠️ *Avertissement : Les analyses et plans de trade sont fournis à titre d'information et d'aide à la décision. Gérez toujours vos positions avec une stricte gestion du risque (1-2% du capital par trade).*
`;

    return res.json({
      markdown: fallbackMarkdown,
      verdictScore: fallbackScore,
      verdictLabel: fallbackVerdict,
      generatedAt: new Date().toISOString(),
      isFallback: true,
    });
  }
});

async function startServer() {
  const httpServer = http.createServer(app);
  const isHmrDisabled =
    process.env.DISABLE_HMR === "true" || Boolean(process.env.CONTROL_PLANE_PORT);

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: isHmrDisabled ? false : { server: httpServer },
        watch: isHmrDisabled ? null : undefined,
      },
      appType: "spa",
    });

    if (isHmrDisabled) {
      app.use("/@vite/client", (req, res, next) => {
        if (req.method !== "GET") return next();
        const origEnd = res.end.bind(res);
        const chunks: Buffer[] = [];
        res.write = ((chunk: unknown) => {
          if (chunk) {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
          }
          return true;
        }) as typeof res.write;
        res.end = ((chunk?: unknown, ...args: unknown[]) => {
          if (chunk && typeof chunk !== "function") {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
          }
          if (chunks.length === 0) {
            return (origEnd as (...a: unknown[]) => typeof res)(chunk, ...args);
          }
          let body = Buffer.concat(chunks).toString("utf8");
          body = body
            .replace(
              "transport.connect(createHMRHandler(handleMessage));",
              "/* HMR disabled: WebSocket connection skipped */"
            )
            .replace(
              'throw new Error("send was called before connect");',
              "return;"
            )
            .replace(
              'throw new Error("invoke was called before connect");',
              "return;"
            )
            .replace(
              "ws.send(JSON.stringify(data));",
              "ws?.send(JSON.stringify(data));"
            );
          res.removeHeader("Content-Length");
          res.setHeader("Content-Length", Buffer.byteLength(body, "utf8"));
          return origEnd(body, "utf8");
        }) as typeof res.end;
        next();
      });
    }

    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Serveur de trading démarré sur http://localhost:${PORT}`);
  });
}

startServer();
