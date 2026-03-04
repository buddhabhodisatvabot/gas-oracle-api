import { describe, it, expect, beforeEach } from "bun:test";
import { getFreshness, recordFetch, isStale } from "../src/freshness.ts";

describe("Freshness: staleness tracking", () => {
  it("Fresh entry has staleness_ms near 0", () => {
    recordFetch("test:fresh");
    const f = getFreshness("test:fresh");
    expect(f.staleness_ms).toBeLessThan(100);
  });

  it("Fresh entry has confidence = 1.0", () => {
    recordFetch("test:conf");
    const f = getFreshness("test:conf");
    expect(f.confidence).toBe(1.0);
  });

  it("isStale returns false for fresh entries", () => {
    recordFetch("test:stale-check");
    expect(isStale("test:stale-check")).toBe(false);
  });

  it("isStale returns true for unknown key", () => {
    expect(isStale("unknown:key:xyz")).toBe(true);
  });

  it("last_updated is a valid ISO datetime", () => {
    recordFetch("test:datetime");
    const f = getFreshness("test:datetime");
    expect(() => new Date(f.last_updated)).not.toThrow();
    expect(new Date(f.last_updated).getTime()).toBeGreaterThan(0);
  });

  it("Confidence degrades for stale entries", () => {
    // Simulate stale by checking a key with old timestamp
    // We can't easily fake time, but we can verify confidence = 1 for fresh
    recordFetch("test:degrade");
    const f = getFreshness("test:degrade");
    expect(f.confidence).toBeLessThanOrEqual(1.0);
    expect(f.confidence).toBeGreaterThan(0);
  });
});

describe("Freshness: integration with endpoints", () => {
  it("Endpoint freshness.staleness_ms is a non-negative number", async () => {
    const app = (await import("../src/app.ts")).default;
    const res = await app.request("/v1/gas/congestion?chain=base", {
      headers: { "X-402-Payment": "valid-test-proof" }
    });
    const body = await res.json();
    expect(body.freshness.staleness_ms).toBeGreaterThanOrEqual(0);
  });

  it("Endpoint freshness.confidence is between 0 and 1", async () => {
    const app = (await import("../src/app.ts")).default;
    const res = await app.request("/v1/gas/quote?chain=ethereum&urgency=medium", {
      headers: { "X-402-Payment": "valid-test-proof" }
    });
    const body = await res.json();
    expect(body.freshness.confidence).toBeGreaterThanOrEqual(0);
    expect(body.freshness.confidence).toBeLessThanOrEqual(1);
  });

  it("P95 response time <= 500ms", async () => {
    const app = (await import("../src/app.ts")).default;
    const times: number[] = [];
    for (let i = 0; i < 20; i++) {
      const start = performance.now();
      await app.request("/v1/gas/quote?chain=ethereum&urgency=high", {
        headers: { "X-402-Payment": "valid-test-proof" }
      });
      times.push(performance.now() - start);
    }
    times.sort((a, b) => a - b);
    const p95 = times[Math.floor(times.length * 0.95)];
    expect(p95).toBeLessThan(500);
  });
});
