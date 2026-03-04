import { describe, it, expect } from "bun:test";
import app from "../src/app.ts";

const VALID_PAYMENT = "valid-test-proof";

async function get(path: string, payment?: string) {
  const headers: Record<string, string> = {};
  if (payment) headers["X-402-Payment"] = payment;
  return app.request(path, { headers });
}

describe("Integration: x402 Paywall", () => {
  it("GET /v1/gas/quote returns 402 without payment", async () => {
    const res = await get("/v1/gas/quote?chain=ethereum&urgency=high");
    expect(res.status).toBe(402);
    const body = await res.json();
    expect(body.error.code).toBe("PAYMENT_REQUIRED");
  });

  it("GET /v1/gas/forecast returns 402 without payment", async () => {
    const res = await get("/v1/gas/forecast?chain=base");
    expect(res.status).toBe(402);
  });

  it("GET /v1/gas/congestion returns 402 without payment", async () => {
    const res = await get("/v1/gas/congestion?chain=ethereum");
    expect(res.status).toBe(402);
  });

  it("402 error envelope has correct shape", async () => {
    const res = await get("/v1/gas/quote?chain=ethereum&urgency=medium");
    const body = await res.json();
    expect(body).toHaveProperty("error.code");
    expect(body).toHaveProperty("error.message");
    expect(typeof body.error.code).toBe("string");
    expect(typeof body.error.message).toBe("string");
  });
});

describe("Integration: GET /v1/gas/quote", () => {
  it("Returns valid quote with payment", async () => {
    const res = await get("/v1/gas/quote?chain=ethereum&urgency=high", VALID_PAYMENT);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.chain).toBe("ethereum");
    expect(body.urgency).toBe("high");
    expect(body.recommended_max_fee_gwei).toBeGreaterThan(0);
    expect(body.inclusion_probability).toBeGreaterThan(0);
    expect(body.inclusion_probability_curve).toBeArray();
    expect(body.freshness).toBeDefined();
    expect(body.meta.api_version).toBe("v1");
    expect(body.meta.request_id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("Returns 400 on invalid chain", async () => {
    const res = await get("/v1/gas/quote?chain=solana&urgency=low", VALID_PAYMENT);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("INVALID_REQUEST");
  });

  it("Returns 400 on missing urgency", async () => {
    const res = await get("/v1/gas/quote?chain=base", VALID_PAYMENT);
    expect(res.status).toBe(400);
  });

  it("Works for all chains", async () => {
    for (const chain of ["ethereum", "base", "optimism", "arbitrum", "polygon"]) {
      const res = await get(`/v1/gas/quote?chain=${chain}&urgency=medium`, VALID_PAYMENT);
      expect(res.status).toBe(200);
    }
  });

  it("Works for all urgency levels", async () => {
    for (const urgency of ["low", "medium", "high", "critical"]) {
      const res = await get(`/v1/gas/quote?chain=base&urgency=${urgency}`, VALID_PAYMENT);
      expect(res.status).toBe(200);
    }
  });

  it("Response includes unique request_id per call", async () => {
    const r1 = await (await get("/v1/gas/quote?chain=base&urgency=low", VALID_PAYMENT)).json();
    const r2 = await (await get("/v1/gas/quote?chain=base&urgency=low", VALID_PAYMENT)).json();
    expect(r1.meta.request_id).not.toBe(r2.meta.request_id);
  });
});

describe("Integration: GET /v1/gas/forecast", () => {
  it("Returns valid forecast with payment", async () => {
    const res = await get("/v1/gas/forecast?chain=ethereum", VALID_PAYMENT);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.chain).toBe("ethereum");
    expect(body.forecasts).toBeArray();
    expect(body.forecasts.length).toBeGreaterThan(0);
    expect(body.trend).toBeDefined();
    expect(body.confidence_score).toBeGreaterThan(0);
    expect(body.meta.api_version).toBe("v1");
  });

  it("Returns 400 on horizonMinutes out of range", async () => {
    const res = await get("/v1/gas/forecast?chain=base&horizonMinutes=3", VALID_PAYMENT);
    expect(res.status).toBe(400);
  });

  it("Each forecast point has required fields", async () => {
    const body = await (await get("/v1/gas/forecast?chain=base&horizonMinutes=30", VALID_PAYMENT)).json();
    for (const p of body.forecasts) {
      expect(p.timestamp).toBeDefined();
      expect(p.estimated_base_fee_gwei).toBeGreaterThanOrEqual(0);
      expect(p.estimated_priority_fee_gwei).toBeGreaterThanOrEqual(0);
      expect(["low","medium","high","critical"]).toContain(p.congestion_prediction);
    }
  });
});

describe("Integration: GET /v1/gas/congestion", () => {
  it("Returns valid congestion state with payment", async () => {
    const res = await get("/v1/gas/congestion?chain=ethereum", VALID_PAYMENT);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.chain).toBe("ethereum");
    expect(["low","medium","high","critical"]).toContain(body.congestion_state);
    expect(body.gas_used_ratio).toBeGreaterThanOrEqual(0);
    expect(body.gas_used_ratio).toBeLessThanOrEqual(1);
    expect(body.pending_tx_count).toBeGreaterThanOrEqual(0);
    expect(body.freshness).toBeDefined();
    expect(body.meta.api_version).toBe("v1");
  });

  it("Returns 400 on missing chain", async () => {
    const res = await get("/v1/gas/congestion", VALID_PAYMENT);
    expect(res.status).toBe(400);
  });
});

describe("Integration: Health endpoint", () => {
  it("GET /health returns ok (no payment needed)", async () => {
    const res = await get("/health");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("ok");
  });
});
