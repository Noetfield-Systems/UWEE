# Architecture / public SSOT v0.1
Status: implemented reference + explicitly planned interfaces. The objective is verified outcome per total cost, not browser minutes.
## Boundaries
Mission specifies user-authorized intent, origin scope, limits, expected condition. Adapter exposes supports and execute. Verifier evaluates result; a digest records extracted content, not proof of external transaction. Receipt records attempts and unknown cost. No new scheduler: caller owns admission, durability, retry policy and identity.
## Execution ladder
0 fresh authorized cache (planned), 1 documented API/MCP (planned), 2 bounded HTTP (implemented), 3 lightweight engine (planned), 4 browser (optional Chromium reference), 5 semantic (planned), 6 visual (planned). Route by capability, trust, measured success and total cost, not fixed order. Never silently downgrade verification or authorization.
## Interfaces
Versioned JSON mission/receipt, portable deterministic skills. Future adapters implement capability and cost bounds; use provider-neutral resource and identity contracts. API/MCP/SDK/CLI evolve independently with compatibility tests.
## Security
Read-only local reference; no auth tokens, cookies reuse, shared tenancy or remote admission. Explicit origin is operator consent, not SSRF protection. A deployed service requires DNS/IP egress policy, network sandbox, browser isolation, secret broker, prompt-injection boundaries, tenant separation and bounded retries. Side-effect operations require explicit intent, idempotency, reconciliation and actual provider receipt.
## Data model (planned)
Tenant -> mission -> attempt -> evidence -> verification; skill -> version -> provenance -> replay results; capability -> origin -> interface -> validity interval. Never share customer data or credentials through public skill manifests.
## Economic model
Cost = inference + runtime + third-party fees + retries + amortized compilation and repair + verification. Divide by independently verified outcomes; report unknown cost separately. Cache/replay only when scope and freshness match. Benchmark comparisons must use same tasks, quality, environment and failure policy.
