# Gas Oracle API

Real-Time Gas & Inclusion Probability Oracle — implementation for [daydreamsai/lucid-agents#178](https://github.com/daydreamsai/lucid-agents/issues/178).

Built with Hono + Zod + Bun. TDD-first, x402 paywall, deterministic outputs.

## Endpoints

All endpoints require `X-402-Payment` header.

| Endpoint | Description |
|----------|-------------|
| `GET /v1/gas/quote?chain=ethereum&urgency=high` | Fee recommendation + inclusion probability |
| `GET /v1/gas/forecast?chain=base&horizonMinutes=30` | Gas price forecast |
| `GET /v1/gas/congestion?chain=polygon` | Network congestion state |
| `GET /health` | Health check (no payment) |

## Supported Chains
`ethereum` · `base` · `optimism` · `arbitrum` · `polygon`

## Run

```bash
bun install
bun test        # 54 tests, all pass
bun run dev     # starts on port 3000
```

## Test

```bash
# With payment
curl -H "X-402-Payment: any-proof" "http://localhost:3000/v1/gas/quote?chain=ethereum&urgency=high"

# Without payment → 402
curl "http://localhost:3000/v1/gas/quote?chain=ethereum&urgency=high"
```

## Architecture

- `src/schemas.ts` — Zod contracts for all request/response shapes
- `src/logic.ts` — deterministic gas computation (seeded PRNG per chain)
- `src/freshness.ts` — staleness tracking and confidence propagation
- `src/app.ts` — Hono routes with x402 middleware

## Test Coverage

- **54 tests** across 4 suites
- Contract: schema validation, error envelopes
- Logic: inclusion probability curves, determinism, multi-chain
- Integration: x402 paywall enforcement, all endpoints, all chains
- Freshness: staleness thresholds, confidence degradation, P95 < 500ms
