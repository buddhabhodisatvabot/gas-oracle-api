import { Hono } from "hono";
import { v4 as uuidv4 } from "uuid";
import {
  QuoteRequestSchema,
  ForecastRequestSchema,
  CongestionRequestSchema,
} from "./schemas.ts";
import { computeQuote, computeCongestion, computeForecast } from "./logic.ts";
import { getFreshness, recordFetch } from "./freshness.ts";

const app = new Hono();

// x402 paywall middleware
function requirePayment(c: any, next: () => any) {
  const payment = c.req.header("X-402-Payment");
  if (!payment) {
    return c.json(
      { error: { code: "PAYMENT_REQUIRED", message: "This endpoint requires payment. Include X-402-Payment header with valid proof." } },
      402
    );
  }
  return next();
}

const meta = () => ({ api_version: "v1" as const, request_id: uuidv4() });

// GET /v1/gas/quote
app.get("/v1/gas/quote", (c) => requirePayment(c, async () => {
  const raw = Object.fromEntries(new URL(c.req.url).searchParams);
  const parsed = QuoteRequestSchema.safeParse(raw);
  if (!parsed.success) {
    return c.json({ error: { code: "INVALID_REQUEST", message: parsed.error.message } }, 400);
  }

  const { chain, urgency, txType, targetBlocks } = parsed.data;
  const key = `quote:${chain}`;
  recordFetch(key);

  const quote = computeQuote(chain, urgency);
  const freshness = getFreshness(key);

  return c.json({
    chain,
    urgency,
    txType,
    ...quote,
    freshness,
    meta: meta(),
  });
}));

// GET /v1/gas/forecast
app.get("/v1/gas/forecast", (c) => requirePayment(c, async () => {
  const raw = Object.fromEntries(new URL(c.req.url).searchParams);
  const parsed = ForecastRequestSchema.safeParse(raw);
  if (!parsed.success) {
    return c.json({ error: { code: "INVALID_REQUEST", message: parsed.error.message } }, 400);
  }

  const { chain, horizonMinutes } = parsed.data;
  const key = `forecast:${chain}`;
  recordFetch(key);

  const forecast = computeForecast(chain, horizonMinutes);
  const freshness = getFreshness(key);

  return c.json({
    chain,
    horizon_minutes: horizonMinutes,
    ...forecast,
    freshness,
    meta: meta(),
  });
}));

// GET /v1/gas/congestion
app.get("/v1/gas/congestion", (c) => requirePayment(c, async () => {
  const raw = Object.fromEntries(new URL(c.req.url).searchParams);
  const parsed = CongestionRequestSchema.safeParse(raw);
  if (!parsed.success) {
    return c.json({ error: { code: "INVALID_REQUEST", message: parsed.error.message } }, 400);
  }

  const { chain } = parsed.data;
  const key = `congestion:${chain}`;
  recordFetch(key);

  const congestion = computeCongestion(chain);
  const freshness = getFreshness(key);

  return c.json({
    chain,
    ...congestion,
    freshness,
    meta: meta(),
  });
}));

// Health
app.get("/health", (c) => c.json({ status: "ok", version: "1.0.0" }));

export default app;

// Run if main
if (import.meta.main) {
  const port = parseInt(process.env.PORT || "3000");
  console.log(`Gas Oracle API running on port ${port}`);
  Bun.serve({ fetch: app.fetch, port });
}
