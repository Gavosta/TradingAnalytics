import type { Express } from "express";
import { GoogleGenAI } from "@google/genai";

const AI_RATE_LIMIT_WINDOW_MS = 60_000;
const AI_RATE_LIMIT_MAX_REQUESTS = 10;
const MAX_RATE_LIMIT_KEYS = 2000;
const aiRateLimitMap = new Map<string, { count: number; resetAt: number }>();

let aiClient: GoogleGenAI | null = null;
function getGeminiClient() {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY missing");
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

export function evictStaleRateLimits(): void {
  const now = Date.now();
  for (const [k, v] of aiRateLimitMap.entries()) {
    if (v.resetAt <= now) aiRateLimitMap.delete(k);
  }
}

function checkAiRateLimit(ip: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const key = (ip || "unknown").slice(0, 64);
  const existing = aiRateLimitMap.get(key);
  if (!existing || existing.resetAt <= now) {
    if (aiRateLimitMap.size >= MAX_RATE_LIMIT_KEYS) {
      const oldestKey = aiRateLimitMap.keys().next().value;
      if (oldestKey !== undefined) aiRateLimitMap.delete(oldestKey);
    }
    aiRateLimitMap.set(key, { count: 1, resetAt: now + AI_RATE_LIMIT_WINDOW_MS });
    return { allowed: true, retryAfterSec: 0 };
  }
  if (existing.count >= AI_RATE_LIMIT_MAX_REQUESTS) {
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)) };
  }
  existing.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

export function registerAiRoutes(app: Express): void {
  app.post("/api/market-ai-analysis", async (req, res) => {
    const clientIp =
      (typeof req.headers["x-forwarded-for"] === "string"
        ? req.headers["x-forwarded-for"].split(",")[0].trim()
        : req.socket.remoteAddress) || "unknown";
    const rate = checkAiRateLimit(clientIp);
    if (!rate.allowed) {
      res.setHeader("Retry-After", String(rate.retryAfterSec));
      return res.status(429).json({
        error: `Trop de requêtes d'analyse IA. Veuillez patienter ${rate.retryAfterSec}s.`,
      });
    }

    const {
      assetSymbol = "ASSET",
      assetName = "Actif",
      timeframe = "1h",
      currentPrice = 0,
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
      userNotes,
    } = req.body || {};

    try {
      const cleanSymbol = String(assetSymbol || "").trim().slice(0, 24);
      const cleanName = String(assetName || "").trim().slice(0, 60);
      const cleanTimeframe = String(timeframe || "1h").trim().slice(0, 10);
      const cleanNotes = userNotes ? String(userNotes).trim().slice(0, 500) : "";
      const numericPrice = Number(currentPrice);

      if (!cleanSymbol || !Number.isFinite(numericPrice) || numericPrice <= 0) {
        return res
          .status(400)
          .json({ error: "Symbole et prix marché en temps réel requis pour l'analyse." });
      }

      const ai = getGeminiClient();
      const model = (process.env.GEMINI_MODEL || "gemini-2.5-flash").trim();

      const prompt = `
Tu es "TraderAI Copilot", un assistant d'analyse technique boursière senior et gestionnaire de risques de niveau Wall Street.
Analyse les données techniques réelles et les indicateurs actuels fournis ci-dessous pour l'actif **${cleanName} (${cleanSymbol})** sur l'unité de temps **${cleanTimeframe}**.

DONNÉES TECHNIQUES ACTUELLES :
- Actif : ${cleanName} (${cleanSymbol})
- Prix Actuel : $${numericPrice} (${priceChange24h >= 0 ? "+" : ""}${priceChange24h}%)
- Tendance globale identifiée : ${trend || "Neutra/Mixte"}
- RSI (14) : ${rsi?.value ?? "N/A"} (Zone : ${rsi?.status ?? "Neutre"})
- MACD : Ligne = ${macd?.macdLine ?? "N/A"}, Signal = ${macd?.signalLine ?? "N/A"}, Histog. = ${macd?.histogram ?? "N/A"} (${macd?.crossSignal ?? "Neutre"})
- Bandes de Bollinger : Supérieure = $${bollinger?.upper ?? "N/A"}, Moyenne = $${bollinger?.middle ?? "N/A"}, Inférieure = $${bollinger?.lower ?? "N/A"} (Position : ${bollinger?.position ?? "N/A"})
- Moyennes Mobiles (EMA) : EMA 20 = $${ema20 ?? "N/A"}, EMA 50 = $${ema50 ?? "N/A"}, EMA 200 = $${ema200 ?? "N/A"}
- Niveaux de Support clés : ${Array.isArray(supportLevels) ? supportLevels.slice(0, 6).join(", ") : "N/A"}
- Niveaux de Résistance clés : ${Array.isArray(resistanceLevels) ? resistanceLevels.slice(0, 6).join(", ") : "N/A"}
- Niveaux Fibonacci : 38.2% ($${fibonacci?.["38.2%"] ?? "N/A"}), 50% ($${fibonacci?.["50%"] ?? "N/A"}), 61.8% ($${fibonacci?.["61.8%"] ?? "N/A"})
- Stochastique %K/%D : ${stochastic?.k ?? "N/A"} / ${stochastic?.d ?? "N/A"}
${cleanNotes ? `- Notes additionnelles du trader : ${cleanNotes}` : ""}

Consignes impératives :
1. Analyse objectivement la confluence des indicateurs (RSI + MACD + EMA + Bollinger + Supports/Résistances).
2. Fournis un diagnostic clair en Français avec une décision argumentée parmi : [ACHAT FORT / ACHAT PRUDENT / CONSERVATION (NEUTRE) / VENTE PRUDENTE / VENTE FORTE].
3. Donne deux scénarios précis (Long et Short) avec Prix d'entrée suggéré, Stop-Loss et Objectifs de Profit (TP1 & TP2).
4. Évalue le ratio Risque/Rendement (R/R) et la volatilité.
5. Adopte un ton professionnel, structuré, lisible et directement exploitable par un trader actif.

Formate ta réponse de façon très propre et structurée en Markdown avec des sections claires (Bilan Synthétique, Confluence des Indicateurs, Plan de Trade Long, Plan de Trade Short, Avertissement de Risque).
`;

      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction:
            "Tu es un assistant expert en trading et analyse technique financière. Réponds toujours en Français avec clarté et précision professionnelle.",
          temperature: 0.3,
        },
      });

      const markdownOutput = response.text || "Analyse indisponible pour le moment.";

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
      console.error("AI analysis error:", error?.message || error);
      return res.status(503).json({
        error:
          "L'analyse IA en temps réel est temporairement indisponible. Vérifiez la configuration de GEMINI_API_KEY.",
      });
    }
  });
}
