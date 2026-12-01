# UWEE — Universal Web Execution Engine

**Give agents a reliable, economical way to operate the web.**

UWEE is an outcome-oriented, provider-independent web execution toolkit. Choose the simplest capable execution path, verify the result, and reuse deterministic skills rather than repeatedly asking a model to rediscover the same workflow.

## Quickstart

Node.js 22+. No API keys or dependencies for the HTTP path.

```sh
git clone https://github.com/Noetfield-Systems/UWEE.git
cd UWEE
npm test
npm run demo
```

```sh
node bin/uwee.mjs run --url https://example.com --expect "Example Domain"
```

Optional local Chromium adapter:
```sh
npm install --no-save playwright
npx playwright install chromium
node bin/uwee.mjs run --url https://example.com --expect "Example Domain" --browser
```

## What exists now

- Typed-in-spirit versioned mission contract and bounded read-only HTTP execution.
- Explicit origin allowlist, timeout, byte limit, no automatic redirects or credentials.
- Capability-based adapter routing and optional Chromium read-only text extraction.
- Separate content verification, attempt receipts, explicit unknown monetary cost.
- Deterministic skill manifests, local fixture demo and automated test suite.

This is an early reference implementation, not a hosted product or a general autonomous computer-use agent. No measured superiority, production isolation, live integrations or guaranteed savings are claimed. Browser allowlists are best-effort request controls, not a security sandbox. Run untrusted websites in isolated environments. Do not expose the local CLI as a multi-tenant network service.

## Architecture

```text
Mission -> validate -> capability router -> HTTP / Chromium
             |                              |
             +---------- verifier <---------+
                             |
                          receipt
```

Read [architecture](docs/ARCHITECTURE.md), [roadmap](docs/ROADMAP.md), [benchmark methodology](docs/BENCHMARK.md), [skill protocol](docs/SKILLS.md), [contributing](CONTRIBUTING.md) and [security](SECURITY.md).

## Direction

API/MCP-first discovery, lightweight browser adapters, semantic execution, verified skill replay, explicit budgets, independent verification and portable receipts. These are planned, not implemented unless listed above.

MIT license. Contributions welcome. No credential sharing, star manipulation, or invented performance claims.
