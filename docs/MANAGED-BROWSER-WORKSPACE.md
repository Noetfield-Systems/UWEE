# Managed browser workspace (source, not commissioned)

UWEE owns the reusable, disposable public-read browser capability. It is deliberately separate from `dedicated-profile` and `chrome-native`: authenticated providers go through Foundry OAuth or the existing secure user handoff, not this reader.

This adds executable `runBrowserRead`, `cloudflareBrowserReadHost` and `isolatedLinuxBrowserReadHost` exports, with the owner application's existing durable WorkPacket lease/receipt store. No new queue, billing account, provider secret, or public endpoint.

## Contract
- Caller supplies trusted owner/tenant/workspace/subject identity, existing task/step IDs, approved origin grant, exact public HTTPS URL, bounded timeout and output bytes. The owner resolves fresh per-task grant and confirms network/egress isolation independently. Auth pages are not approved targets.
- Existing ledger atomically claims exact identity, task, step and SHA-256 request digest, before provider launch. It must reserve the requested operation duration **plus 60 seconds** of possible provider idle tail, and account quota/concurrency. A concurrent claim, changed digest, ambiguous cleanup or exhausted budget is not a second admission. A crash with no recorded result is an in-flight/unknown claim, not permission to recreate.
- Open an independent browser and context for one step. Cloudflare adapter injects the existing binding and official Playwright >=1.3.6, fixed host allowlist, 60-second idle window; Linux adapter injects Chromium and independently verified host/network isolation. Both allow only exact origin HTTPS GET/HEAD, block WebSockets, service workers, downloads, and disallowed redirects. No persistent browser profile and no master token.
- Close the browser before committing its receipt, including on deadline/error. A verified close may release reserved quota; an unknown close retains reservation until provider readback or expiry reconciled by the existing owner ledger. A prior receipt is metadata only, not reconstructed output. The owner persists authorized output in its existing artifact store, not in this adapter.
- Actual provider launch failure is sanitized; no automatic fallback or retries. A new step can independently choose the other approved host if owner policy grants it. On restart restore task checkpoint/receipt, not authentication state or copied cookies. An actual authenticated login uses the existing dedicated-host handoff and secure vault separately.

No hard cloud cost cap is asserted: process death can leave a Browser Run session until idle timeout and authenticated live view can extend its activity. This disposable path does not expose live-view or CDP URLs to ordinary agent text. A separate owner-authorized read-only Live View could be projected through existing secure app controls.

## Provider selection (verified official documentation, December 28, 2026)

| Platform | Current public pricing/limits | Appropriate role |
|---|---|---|
| Cloudflare Browser Run | Free 10 browser-min/day; Workers Paid includes 10 browser-hours per month, then US$0.09/hr; concurrent usage can also be charged | Existing short browser tasks, CDP/Playwright/live view; no terminal |
| Browserbase | Free 1 browser-hour/mo; Developer starts $20/mo | Alternate browser-only, not needed for current v1 |
| Browserless | Free 1k units/mo (up to 30s per unit, 2 browsers) | Alternate browser-only, no always-on desktop |
| E2B | New eligible accounts get $100 credits; Hobby maximum 1h continuous runtime, compute billed by second | Candidate genuine Linux sandbox with terminal/files/desktop, not permanent free |
| Existing isolated Linux/Runway host | Existing host only if actual execution and network isolation are commissioned | Real terminal, files/MD and Chromium; repository-executor readiness must be verified independently |

Official links: https://developers.cloudflare.com/browser-run/pricing/ • https://developers.cloudflare.com/browser-run/features/guardrails/ • https://developers.cloudflare.com/browser-run/features/reuse-sessions/ • https://developers.cloudflare.com/browser-run/features/live-view/ • https://www.browserbase.com/pricing • https://www.browserless.io/pricing • https://docs.e2b.dev/billing

Head agents should prefer existing owner-hosted Linux workspace for real terminal/files/Markdown execution and use browser-only Cloudflare sessions on demand; native UI projects terminal/preview/receipt from the same WorkPacket. Never keep an idle browser running merely to simulate a living agent. The actual host pairing, project authority, quota admission, Linux isolation and hosted browser end-to-end execution remain separate commissioning steps.

Local policy/transport tests: `node --test test/managed-browser.test.mjs`. Browser acceptance: `node acceptance/managed-browser.mjs` with existing Playwright CI dependency. No public provider account or external calls are involved.
