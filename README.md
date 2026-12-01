# UWEE — Universal Web Execution Engine

**Learn once. Execute anywhere.**

An independent, open-source multi-engine web execution runtime for AI agents.

Our goal is a standalone runtime that combines direct APIs, lightweight browser engines, full browsers, agent intelligence and reusable verified skills. No proprietary company OS, internal CRM or hosted account is required to use the open core.

UWEE is an outcome-oriented, provider-independent web execution toolkit. Choose the simplest capable execution path, verify the result, and reuse deterministic skills rather than repeatedly asking a model to rediscover the same workflow.

## Get started — v0.5 preview

Install from source (Node 22+, supported native platform):

```sh
npm install -g github:Noetfield-Systems/UWEE
uwee setup
uwee doctor
uwee native --session demo open https://example.com
uwee native --session demo snapshot
uwee native --session demo close
```

`setup` and `doctor` delegate to upstream; `uwee mcp` starts the upstream MCP server. No account needed for local browser. Agent configuration: use `uwee mcp` as the stdio command, or read [UWEE agent skill](skills/uwee/SKILL.md). Registry publishing and real external clients are not yet verified. GitHub global install example is a target path; CI checks a clean npm tarball install.

## Upstream-first browser runtime (preview)

UWEE directly reuses the pinned [Vercel agent-browser](https://github.com/vercel-labs/agent-browser) 0.45.0 runtime (Apache-2.0) instead of rebuilding its browser commands. The `native` subcommand forwards arguments to the installed upstream CLI without a shell. All native capabilities belong to upstream; UWEE-specific routing and reusable skills remain separate. Use explicit authorization; native mode does not inherit UWEE's reference origin filter or verifier.

```sh
npm install --include=optional
node bin/uwee.mjs native install
node bin/uwee.mjs native open https://example.com
node bin/uwee.mjs native snapshot
node bin/uwee.mjs native close
```

See [upstream reuse](docs/UPSTREAM.md). The existing reference commands remain supported.

## Agent integration and recording

See [agent setup](docs/AGENT-SETUP.md) for native MCP, Chrome CDP attachment, lightweight engines and upstream flow recording. Use `uwee flow-seal` and `uwee flow-run` to bind an existing upstream flow to a separate HTTP exact-value oracle. Explicit authorization and trusted local flow are required; uncertain effects are never automatically retried. See [launch kit](docs/LAUNCH.md) and CI for verified support.

## Portable outcomes

A local read-only capsule describes an expected exact string and two same-origin routes (documented HTTP endpoint and native browser page). Seal, run either route or try HTTP then native when the exact-value check fails. No automatic learning, write replay or monetary optimization claim.

See [capsule guide](docs/CAPSULES.md). Existing reference APIs remain available.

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

## Interactive browser (v0.3)

```sh
npm install --no-save --package-lock=false playwright@1.56.1
npx playwright install chromium
npm link
uwee browser open https://example.com --session demo
uwee browser snapshot --session demo
uwee browser screenshot example.png --session demo
uwee browser close --session demo
```

Named live browser sessions, element refs, click/fill/press/select/check, text, navigation, screenshots and visible-text verification. See [interactive guide](docs/INTERACTIVE.md). Linux/macOS; no account required. Scope fixed at launch, no production isolation claim.

## What exists now

- Typed-in-spirit versioned mission contract and bounded read-only HTTP execution.
- Explicit origin allowlist, timeout, byte limit, no automatic redirects or credentials.
- Capability-based adapter routing and optional Chromium read-only text extraction.
- Separate content verification, attempt receipts, explicit unknown monetary cost.
- Deterministic skill manifests, local fixture demo and automated test suite.

This is an early reference implementation, not a hosted product or a general autonomous computer-use agent. No measured superiority, production isolation, live integrations or guaranteed savings are claimed. Browser allowlists are best-effort request controls, not a security sandbox. Run untrusted websites in isolated environments. Do not expose the local CLI as a multi-tenant network service.

## v0.2 reference additions

- Normalized receipt profiler (includes failures, unknown costs remain unknown).
- Explicit multi-step read-only skill compiler with digest and scoped replay.
- HTTP-to-Chromium fallback, local configured MCP tool, static markup readiness checks.
- Agent Skill instructions and a 100-step local replay demo.

Run `npm run compiler-demo` or `node bin/uwee.mjs profile --file examples/receipts.json`. See [v0.2 guide](docs/V02.md) for commands, scope and limitations. No native competitor import, automatic learning, production isolation or proven savings yet.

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

The full product ambition includes authorized interactive browser sessions, multi-engine routing, action and observation contracts, model-independent execution, persistent operational knowledge, parallel execution and local/optional hosted deployment. The original mission path remains read-only; v0.3 introduces a separate interactive local harness. Regression testing is one use case, not the product category.

See [product vision](docs/PRODUCT-VISION.md).

API/MCP-first discovery, lightweight browser adapters, semantic execution, verified skill replay, explicit budgets, independent verification and portable receipts. These are planned, not implemented unless listed above.

MIT license. Contributions welcome. No credential sharing, star manipulation, or invented performance claims.
