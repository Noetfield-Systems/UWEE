# Interactive browser quickstart (v0.3)
Inspired by the developer experience of agent-browser and Browser Harness, independently implemented using Playwright. Node 22+, Linux/macOS named sessions, no account or model required.
```sh
npm install --no-save --package-lock=false playwright@1.56.1
npx playwright install chromium
npm link
uwee browser open https://example.com --session demo
uwee browser snapshot --session demo
uwee browser screenshot example.png --session demo
uwee browser close --session demo
```
Snapshot returns visible interactive element refs, label/name/type and bounded text. Use click REF, fill REF TEXT, press REF KEY, select REF VALUE, check/uncheck REF; re-snapshot after actions. Named sessions retain a browser across CLI processes. Same-user Unix socket, serial commands, idle closure after 5 minutes. Explicit scope set at creation (initial origin plus optional --origin values); create a different session to change scope. Firefox/WebKit selection is exposed but not yet commissioned; install corresponding Playwright browsers separately. Chromium is CI target.
Actions may cause real external effects; use only an authorized account and intended actions, never blindly repeat writes. No credential storage; avoid secrets in command-line arguments. The origin request filtering is best effort, not a network sandbox or multi-tenant boundary. Blocks WebSockets, cross-origin subresources and popups, which may break many sites. No arbitrary eval, file upload, downloads, iframe refs or browser profile attachment yet. Browser state is in memory; process exit loses it. Verification checks visible text only, not proof of payment or other transaction. No measured competitor parity or superiority.
