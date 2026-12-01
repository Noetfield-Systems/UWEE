# Portable outcomes preview
The same exact-string outcome can be checked via a documented HTTP endpoint (plain body or one JSON string field) or native agent-browser page body text. This is a small read-only proof of outcome portability, not general task translation or an independent business transaction oracle. Define both routes explicitly; no generated endpoints, arbitrary code or model inference.
```json
{"name":"catalog-status","expected":"In stock","routes":[{"engine":"http","url":"https://example.com/api/status","jsonKey":"status"},{"engine":"native","url":"https://example.com/status"}]}
```
Illustrative schema only; replace with your actual authorized endpoints. Run:
```sh
uwee capsule-seal --file task.json > capsule.json
uwee capsule-run --file capsule.json --origin https://example.com --engine http
uwee capsule-run --file capsule.json --origin https://example.com --engine native
uwee capsule-run --file capsule.json --origin https://example.com
```
Digest protects accidental edits, not authenticity. Both routes must share an origin; operator separately authorizes origin. Native uses fresh random session, temporary config, hostname restriction and final origin checks, not a sandbox or exact network-level origin containment. Only use trusted authorized sites with no side effects on navigation. Native commands have per-command timeouts, not a hard total deadline; cleanup best effort. No credentials in manifests. Receipts contain actual elapsed time and exact-value hash; monetary cost unknown, model calls zero for these explicit routes. HTTP-first heuristic not an economic optimizer. Use `npm run acceptance:capsule` with installed Chromium/Playwright to reproduce.
