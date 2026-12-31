import express from "express";
import http from "http";
import path from "path";
import dotenv from "dotenv";
import { registerCalendarRoutes } from "./server/calendar";
import { evictStaleMarketCaches, registerMarketRoutes } from "./server/markets";
import { registerNewsRoutes } from "./server/news";
import { evictStaleRateLimits, registerAiRoutes } from "./server/ai";

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "0.0.0.0";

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

// Health check endpoint
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// Register modular API routers
registerCalendarRoutes(app);
registerMarketRoutes(app);
registerNewsRoutes(app);
registerAiRoutes(app);

// Periodically evict stale in-memory caches and rate-limit entries
setInterval(() => {
  evictStaleMarketCaches();
  evictStaleRateLimits();
}, 5 * 60_000).unref();

async function startServer() {
  const httpServer = http.createServer(app);
  const isHmrDisabled =
    process.env.DISABLE_HMR === "true" || Boolean(process.env.CONTROL_PLANE_PORT);

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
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
    const distPath = process.env.DIST_PATH
      ? path.resolve(process.env.DIST_PATH)
      : path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  httpServer.listen(PORT, HOST, () => {
    console.log(
      `Serveur de trading démarré sur http://${HOST === "0.0.0.0" ? "localhost" : HOST}:${PORT}`
    );
  });
}

startServer();
