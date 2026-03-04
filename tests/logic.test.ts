import { describe, it, expect } from "bun:test";
import { inclusionProbability, buildInclusionCurve, estimatedInclusionBlocks, computeQuote, computeCongestion, computeForecast } from "../src/logic.ts";

describe("Logic: Inclusion probability", () => {
  it("P(0 blocks) = 0", () => {
    expect(inclusionProbability(0, 0.5)).toBe(0);
  });

  it("P(∞) approaches 1", () => {
    expect(inclusionProbability(100, 0.5)).toBeGreaterThan(0.999);
  });

  it("Higher lambda = faster inclusion", () => {
    expect(inclusionProbability(3, 0.9)).toBeGreaterThan(inclusionProbability(3, 0.3));
  });

  it("Curve is monotonically increasing", () => {
    const curve = buildInclusionCurve(0.4);
    for (let i = 1; i < curve.length; i++) {
      expect(curve[i].probability).toBeGreaterThanOrEqual(curve[i - 1].probability);
    }
  });

  it("Curve blocks are sequential starting at 1", () => {
    const curve = buildInclusionCurve(0.4, 5);
    expect(curve.map(p => p.blocks)).toEqual([1, 2, 3, 4, 5]);
  });

  it("estimatedInclusionBlocks returns reasonable values", () => {
    const blocks = estimatedInclusionBlocks(0.5);
    expect(blocks).toBeGreaterThan(0);
    expect(blocks).toBeLessThan(50);
    // Verify the claimed blocks actually achieve 95% prob
    expect(inclusionProbability(blocks, 0.5)).toBeGreaterThanOrEqual(0.95);
  });
});

describe("Logic: computeQuote", () => {
  it("Returns valid numbers for all chains", () => {
    for (const chain of ["ethereum", "base", "optimism", "arbitrum", "polygon"] as const) {
      const q = computeQuote(chain, "medium");
      expect(q.base_fee_gwei).toBeGreaterThan(0);
      expect(q.priority_fee_gwei).toBeGreaterThanOrEqual(0);
      expect(q.recommended_max_fee_gwei).toBeGreaterThan(q.base_fee_gwei);
      expect(q.inclusion_probability).toBeGreaterThanOrEqual(0);
      expect(q.inclusion_probability).toBeLessThanOrEqual(1);
      expect(q.confidence_score).toBeGreaterThan(0);
      expect(q.confidence_score).toBeLessThanOrEqual(1);
    }
  });

  it("Critical urgency has higher fees than low urgency", () => {
    const low = computeQuote("ethereum", "low");
    const critical = computeQuote("ethereum", "critical");
    expect(critical.priority_fee_gwei).toBeGreaterThan(low.priority_fee_gwei);
  });

  it("Is deterministic — same inputs same outputs", () => {
    const a = computeQuote("ethereum", "high");
    const b = computeQuote("ethereum", "high");
    expect(a.base_fee_gwei).toBe(b.base_fee_gwei);
    expect(a.priority_fee_gwei).toBe(b.priority_fee_gwei);
  });

  it("Base chain has much lower fees than ethereum", () => {
    const eth = computeQuote("ethereum", "medium");
    const base = computeQuote("base", "medium");
    expect(eth.base_fee_gwei).toBeGreaterThan(base.base_fee_gwei * 10);
  });
});

describe("Logic: computeCongestion", () => {
  it("gas_used_ratio is between 0 and 1", () => {
    for (const chain of ["ethereum", "base", "optimism", "arbitrum", "polygon"] as const) {
      const c = computeCongestion(chain);
      expect(c.gas_used_ratio).toBeGreaterThanOrEqual(0);
      expect(c.gas_used_ratio).toBeLessThanOrEqual(1);
    }
  });

  it("Is deterministic", () => {
    const a = computeCongestion("ethereum");
    const b = computeCongestion("ethereum");
    expect(a.gas_used_ratio).toBe(b.gas_used_ratio);
    expect(a.pending_tx_count).toBe(b.pending_tx_count);
  });

  it("Low-congestion chains have no blocks_until_relief", () => {
    const base = computeCongestion("base");
    expect(base.congestion_state).toBe("low");
    expect(base.blocks_until_relief).toBeUndefined();
  });

  it("High-congestion chains provide blocks_until_relief", () => {
    const eth = computeCongestion("ethereum");
    expect(eth.congestion_state).toBe("high");
    expect(eth.blocks_until_relief).toBeDefined();
  });
});

describe("Logic: computeForecast", () => {
  it("Returns at least one forecast point", () => {
    const f = computeForecast("ethereum", 30);
    expect(f.forecasts.length).toBeGreaterThan(0);
  });

  it("Forecast timestamps are in the future", () => {
    const now = Date.now();
    const f = computeForecast("base", 30);
    for (const point of f.forecasts) {
      expect(new Date(point.timestamp).getTime()).toBeGreaterThan(now);
    }
  });

  it("Forecast timestamps are ordered", () => {
    const f = computeForecast("ethereum", 60);
    for (let i = 1; i < f.forecasts.length; i++) {
      expect(new Date(f.forecasts[i].timestamp).getTime())
        .toBeGreaterThan(new Date(f.forecasts[i-1].timestamp).getTime());
    }
  });

  it("Longer horizon has lower confidence", () => {
    const short = computeForecast("ethereum", 10);
    const long = computeForecast("ethereum", 60);
    expect(long.confidence_score).toBeLessThanOrEqual(short.confidence_score);
  });

  it("All fees are non-negative", () => {
    const f = computeForecast("polygon", 30);
    for (const p of f.forecasts) {
      expect(p.estimated_base_fee_gwei).toBeGreaterThanOrEqual(0);
      expect(p.estimated_priority_fee_gwei).toBeGreaterThanOrEqual(0);
    }
  });
});
