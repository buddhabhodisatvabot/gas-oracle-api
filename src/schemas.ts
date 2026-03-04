import { z } from "zod";

export const ChainEnum = z.enum(["ethereum", "base", "optimism", "arbitrum", "polygon"]);
export const UrgencyEnum = z.enum(["low", "medium", "high", "critical"]);
export const TxTypeEnum = z.enum(["transfer", "swap", "contract", "nft"]);
export const CongestionEnum = z.enum(["low", "medium", "high", "critical"]);
export const TrendEnum = z.enum(["rising", "falling", "stable", "volatile"]);

// --- Request schemas ---
export const QuoteRequestSchema = z.object({
  chain: ChainEnum,
  urgency: UrgencyEnum,
  txType: TxTypeEnum.optional().default("transfer"),
  targetBlocks: z.coerce.number().int().min(1).max(100).optional().default(3),
});

export const ForecastRequestSchema = z.object({
  chain: ChainEnum,
  horizonMinutes: z.coerce.number().int().min(5).max(60).optional().default(30),
});

export const CongestionRequestSchema = z.object({
  chain: ChainEnum,
});

// --- Shared subschemas ---
export const FreshnessSchema = z.object({
  last_updated: z.string().datetime(),
  staleness_ms: z.number().nonnegative(),
  confidence: z.number().min(0).max(1),
});

export const MetaSchema = z.object({
  api_version: z.literal("v1"),
  request_id: z.string().uuid(),
});

export const InclusionCurvePointSchema = z.object({
  blocks: z.number().int().positive(),
  probability: z.number().min(0).max(1),
});

// --- Response schemas ---
export const QuoteResponseSchema = z.object({
  chain: ChainEnum,
  urgency: UrgencyEnum,
  txType: TxTypeEnum,
  recommended_max_fee_gwei: z.number().positive(),
  priority_fee_gwei: z.number().nonnegative(),
  base_fee_gwei: z.number().nonnegative(),
  inclusion_probability: z.number().min(0).max(1),
  inclusion_probability_curve: z.array(InclusionCurvePointSchema),
  estimated_inclusion_blocks: z.number().int().positive(),
  confidence_score: z.number().min(0).max(1),
  freshness: FreshnessSchema,
  meta: MetaSchema,
});

export const ForecastPointSchema = z.object({
  timestamp: z.string().datetime(),
  estimated_base_fee_gwei: z.number().nonnegative(),
  estimated_priority_fee_gwei: z.number().nonnegative(),
  congestion_prediction: CongestionEnum,
});

export const ForecastResponseSchema = z.object({
  chain: ChainEnum,
  horizon_minutes: z.number().int().positive(),
  forecasts: z.array(ForecastPointSchema).min(1),
  trend: TrendEnum,
  confidence_score: z.number().min(0).max(1),
  freshness: FreshnessSchema,
  meta: MetaSchema,
});

export const CongestionResponseSchema = z.object({
  chain: ChainEnum,
  congestion_state: CongestionEnum,
  current_base_fee_gwei: z.number().nonnegative(),
  gas_used_ratio: z.number().min(0).max(1),
  pending_tx_count: z.number().int().nonnegative(),
  blocks_until_relief: z.number().int().nonnegative().optional(),
  confidence_score: z.number().min(0).max(1),
  freshness: FreshnessSchema,
  meta: MetaSchema,
});

export const ErrorResponseSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
});

export type QuoteRequest = z.infer<typeof QuoteRequestSchema>;
export type ForecastRequest = z.infer<typeof ForecastRequestSchema>;
export type CongestionRequest = z.infer<typeof CongestionRequestSchema>;
export type QuoteResponse = z.infer<typeof QuoteResponseSchema>;
export type ForecastResponse = z.infer<typeof ForecastResponseSchema>;
export type CongestionResponse = z.infer<typeof CongestionResponseSchema>;
export type Chain = z.infer<typeof ChainEnum>;
export type Urgency = z.infer<typeof UrgencyEnum>;
export type CongestionState = z.infer<typeof CongestionEnum>;
