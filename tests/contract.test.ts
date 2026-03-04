import { describe, it, expect } from "bun:test";
import {
  QuoteRequestSchema,
  ForecastRequestSchema,
  CongestionRequestSchema,
  QuoteResponseSchema,
  ForecastResponseSchema,
  CongestionResponseSchema,
} from "../src/schemas.ts";

describe("Contract: Request schemas", () => {
  it("QuoteRequest accepts valid input", () => {
    const r = QuoteRequestSchema.parse({ chain: "ethereum", urgency: "high" });
    expect(r.chain).toBe("ethereum");
    expect(r.urgency).toBe("high");
    expect(r.txType).toBe("transfer"); // default
    expect(r.targetBlocks).toBe(3); // default
  });

  it("QuoteRequest rejects invalid chain", () => {
    expect(() => QuoteRequestSchema.parse({ chain: "solana", urgency: "low" })).toThrow();
  });

  it("QuoteRequest rejects targetBlocks out of range", () => {
    expect(() => QuoteRequestSchema.parse({ chain: "base", urgency: "low", targetBlocks: 200 })).toThrow();
    expect(() => QuoteRequestSchema.parse({ chain: "base", urgency: "low", targetBlocks: 0 })).toThrow();
  });

  it("ForecastRequest defaults horizonMinutes to 30", () => {
    const r = ForecastRequestSchema.parse({ chain: "base" });
    expect(r.horizonMinutes).toBe(30);
  });

  it("ForecastRequest rejects horizonMinutes out of range", () => {
    expect(() => ForecastRequestSchema.parse({ chain: "base", horizonMinutes: 4 })).toThrow();
    expect(() => ForecastRequestSchema.parse({ chain: "base", horizonMinutes: 61 })).toThrow();
  });

  it("CongestionRequest requires chain", () => {
    expect(() => CongestionRequestSchema.parse({})).toThrow();
  });

  it("All 5 chains are accepted", () => {
    for (const chain of ["ethereum", "base", "optimism", "arbitrum", "polygon"]) {
      expect(() => CongestionRequestSchema.parse({ chain })).not.toThrow();
    }
  });
});

describe("Contract: Response schemas", () => {
  it("QuoteResponse validates correct shape", () => {
    const now = new Date().toISOString();
    const r = QuoteResponseSchema.parse({
      chain: "ethereum",
      urgency: "high",
      txType: "swap",
      recommended_max_fee_gwei: 35.5,
      priority_fee_gwei: 2.0,
      base_fee_gwei: 25.0,
      inclusion_probability: 0.87,
      inclusion_probability_curve: [{ blocks: 1, probability: 0.45 }, { blocks: 3, probability: 0.87 }],
      estimated_inclusion_blocks: 5,
      confidence_score: 0.92,
      freshness: { last_updated: now, staleness_ms: 0, confidence: 1.0 },
      meta: { api_version: "v1", request_id: "550e8400-e29b-41d4-a716-446655440000" },
    });
    expect(r.chain).toBe("ethereum");
  });

  it("QuoteResponse rejects inclusion_probability > 1", () => {
    const now = new Date().toISOString();
    expect(() => QuoteResponseSchema.parse({
      chain: "base", urgency: "low", txType: "transfer",
      recommended_max_fee_gwei: 1, priority_fee_gwei: 0.1, base_fee_gwei: 0.08,
      inclusion_probability: 1.5,
      inclusion_probability_curve: [],
      estimated_inclusion_blocks: 3,
      confidence_score: 0.9,
      freshness: { last_updated: now, staleness_ms: 0, confidence: 1.0 },
      meta: { api_version: "v1", request_id: "550e8400-e29b-41d4-a716-446655440000" },
    })).toThrow();
  });

  it("Error envelope matches schema", () => {
    const { ErrorResponseSchema } = require("../src/schemas.ts");
    const err = ErrorResponseSchema.parse({ error: { code: "PAYMENT_REQUIRED", message: "Pay first" } });
    expect(err.error.code).toBe("PAYMENT_REQUIRED");
  });
});
