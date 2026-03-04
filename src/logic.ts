import type { Chain, Urgency, CongestionState } from "./schemas.ts";

// Seeded PRNG (mulberry32) — deterministic per chain
function seededRandom(seed: number) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function chainSeed(chain: Chain): number {
  return [...chain].reduce((acc, c) => acc + c.charCodeAt(0), 0);
}

// Chain base parameters
const CHAIN_PARAMS: Record<Chain, {
  base_fee: number;      // gwei
  priority_fee: number;  // gwei
  congestion: CongestionState;
  gas_used_ratio: number;
  pending_tx: number;
  confidence: number;
}> = {
  ethereum:  { base_fee: 24.5,  priority_fee: 1.5,  congestion: "high",   gas_used_ratio: 0.78, pending_tx: 95000,  confidence: 0.92 },
  base:      { base_fee: 0.08,  priority_fee: 0.01, congestion: "low",    gas_used_ratio: 0.22, pending_tx: 3200,   confidence: 0.95 },
  optimism:  { base_fee: 0.05,  priority_fee: 0.01, congestion: "low",    gas_used_ratio: 0.18, pending_tx: 2800,   confidence: 0.94 },
  arbitrum:  { base_fee: 0.12,  priority_fee: 0.02, congestion: "medium", gas_used_ratio: 0.45, pending_tx: 18000,  confidence: 0.91 },
  polygon:   { base_fee: 48.0,  priority_fee: 32.0, congestion: "medium", gas_used_ratio: 0.52, pending_tx: 42000,  confidence: 0.88 },
};

// Urgency multipliers for fees
const URGENCY_MULTIPLIER: Record<Urgency, { fee: number; lambda: number }> = {
  low:      { fee: 0.8,  lambda: 0.15 },
  medium:   { fee: 1.0,  lambda: 0.30 },
  high:     { fee: 1.5,  lambda: 0.55 },
  critical: { fee: 2.5,  lambda: 0.90 },
};

// Poisson inclusion probability: P(included within n blocks) = 1 - e^(-lambda * n)
export function inclusionProbability(blocks: number, lambda: number): number {
  return Math.min(1, 1 - Math.exp(-lambda * blocks));
}

export function buildInclusionCurve(lambda: number, maxBlocks = 20): Array<{ blocks: number; probability: number }> {
  return Array.from({ length: maxBlocks }, (_, i) => ({
    blocks: i + 1,
    probability: Math.round(inclusionProbability(i + 1, lambda) * 10000) / 10000,
  }));
}

export function estimatedInclusionBlocks(lambda: number, targetProbability = 0.95): number {
  // Solve: 1 - e^(-lambda * n) >= targetProbability => n >= -ln(1-p)/lambda
  return Math.ceil(-Math.log(1 - targetProbability) / lambda);
}

export function computeQuote(chain: Chain, urgency: Urgency) {
  const params = CHAIN_PARAMS[chain];
  const mult = URGENCY_MULTIPLIER[urgency];
  const rng = seededRandom(chainSeed(chain) + urgency.length);

  const base_fee = params.base_fee * (1 + rng() * 0.05); // ±5% variance
  const priority_fee = params.priority_fee * mult.fee * (1 + rng() * 0.05);
  const recommended_max_fee = base_fee * 1.25 + priority_fee;
  const lambda = mult.lambda;
  const curve = buildInclusionCurve(lambda);
  const targetBlocks = estimatedInclusionBlocks(lambda);

  return {
    base_fee_gwei: Math.round(base_fee * 1000) / 1000,
    priority_fee_gwei: Math.round(priority_fee * 1000) / 1000,
    recommended_max_fee_gwei: Math.round(recommended_max_fee * 1000) / 1000,
    inclusion_probability: Math.round(inclusionProbability(3, lambda) * 10000) / 10000,
    inclusion_probability_curve: curve,
    estimated_inclusion_blocks: targetBlocks,
    confidence_score: params.confidence,
  };
}

export function computeCongestion(chain: Chain) {
  const p = CHAIN_PARAMS[chain];
  const rng = seededRandom(chainSeed(chain) * 3);
  const ratio_jitter = (rng() - 0.5) * 0.04;

  return {
    congestion_state: p.congestion,
    current_base_fee_gwei: Math.round(p.base_fee * 1000) / 1000,
    gas_used_ratio: Math.min(1, Math.max(0, Math.round((p.gas_used_ratio + ratio_jitter) * 1000) / 1000)),
    pending_tx_count: p.pending_tx,
    blocks_until_relief: p.congestion === "low" ? undefined : Math.ceil(p.pending_tx / 500),
    confidence_score: p.confidence,
  };
}

const TREND_BY_CONGESTION: Record<CongestionState, "rising" | "falling" | "stable" | "volatile"> = {
  low:      "stable",
  medium:   "stable",
  high:     "rising",
  critical: "volatile",
};

export function computeForecast(chain: Chain, horizonMinutes: number) {
  const p = CHAIN_PARAMS[chain];
  const rng = seededRandom(chainSeed(chain) * 7 + horizonMinutes);
  const intervalMinutes = Math.max(5, Math.floor(horizonMinutes / 6));
  const steps = Math.ceil(horizonMinutes / intervalMinutes);
  const now = new Date();

  const forecasts = Array.from({ length: steps }, (_, i) => {
    const t = new Date(now.getTime() + (i + 1) * intervalMinutes * 60_000);
    const drift = 1 + (rng() - 0.48) * 0.12 * (i + 1);
    const base = Math.max(0, p.base_fee * drift);
    const priority = Math.max(0, p.priority_fee * (1 + (rng() - 0.5) * 0.1));

    // Congestion drifts slightly
    const congestion: CongestionState =
      base > p.base_fee * 1.3 ? "high"
      : base < p.base_fee * 0.7 ? "low"
      : p.congestion;

    return {
      timestamp: t.toISOString(),
      estimated_base_fee_gwei: Math.round(base * 1000) / 1000,
      estimated_priority_fee_gwei: Math.round(priority * 1000) / 1000,
      congestion_prediction: congestion,
    };
  });

  return {
    forecasts,
    trend: TREND_BY_CONGESTION[p.congestion],
    confidence_score: Math.max(0.5, p.confidence - 0.05 * Math.floor(horizonMinutes / 15)),
  };
}
