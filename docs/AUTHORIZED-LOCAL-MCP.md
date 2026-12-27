# Explicit Chrome → native host → local MCP handoff

## Implemented in source

No duplicate login or connector broker. This is only an optional local browser capability for independently approved content, after the OAuth-first recommendation.

1. Owner-controlled desktop host obtains authenticated owner/tenant/workspace/subject and an explicit requested HTTPS origin and Chrome tab ID. It calls `createLocalHandoffBridge` from `uwee-local/local-handoff`. The in-memory process creates a random one-use invitation, valid five minutes, tied to that exact scope, and opens an ephemeral IPv4 **loopback-only** listener. It must display the invitation securely to the owner outside any model, tool result or application log.
2. User opens UWEE Chrome browser action on the intended tab, selects visible non-sensitive text, captures it and reviews the preview. Enter the one-time local invitation and click *Approve and send locally*. The popup checks the active tab and exact origin again. The only content sent through `chrome.runtime.sendNativeMessage` is that selected text, local invitation, origin and tab ID. No arbitrary extension API or browser history access. User's existing signed-in Chrome session is not copied.
3. Chrome launches the registered reviewed `com.noetfield.uwee_handoff` native host. Its host checks the caller against one specific extension ID configured in the native launcher. Native messages have bounded 32-bit native-endian length/UTF-8 framing and one response. The host sends an AES-256-GCM encrypted request to the loopback relay using the invitation key; request and response use separately derived keys and receipt-bound nonce. No redirect, cross-site Origin, non-loopback network or unauthenticated receipt is accepted. A request is consumed atomically; retry cannot duplicate a receipt.
4. The owner-bound MCP stdio adapter `serveHandoffMcp` from `uwee-local/handoff-mcp` exposes only `uwee_approved_tabs` (opaque receipt ID, exact origin/tab, expiry) and `uwee_read_approved_selection` (one exact receipt once). It does not expose invitations or grant creation, arbitrary clicks or shell, cookies, passwords, browser credentials, MFA, OAuth tokens, or any remote controls. Revocation immediately clears content and closes relay; expiry denies reads, and the receipt history only holds timestamps and opaque IDs.
5. Independent products embed this adapter behind their own established trusted owner authorization. Foundry OAuth remains the first choice for an API connector. Existing native desktop pairing/authority remains private; no transfer of master secrets.

## Commissioning still required

No native host has been installed or signed by this source review. The included `native-host/manifest.template.json` is deliberately nonfunctional until a reviewed launcher and exact released extension ID are configured. Official Chrome native-messaging installation:

- Mac: user-specific Google Chrome NativeMessagingHosts manifest at `~/Library/Application Support/Google/Chrome/NativeMessagingHosts/com.noetfield.uwee_handoff.json`; use the reviewed executable's absolute path.
- Windows: reviewed signed native launcher and user-level registry key `HKEY_CURRENT_USER\\SOFTWARE\\Google\\Chrome\\NativeMessagingHosts\\com.noetfield.uwee_handoff` targeting the host manifest's absolute path. A Windows executable launcher/wrapper is not included in this source PR.
- Manifest `allowed_origins` must contain only the exact extension ID. The launcher sets `UWEE_CHROME_EXTENSION_ID` to the same 32-character ID and invokes `uwee-chrome-native` with Chrome's origin argument. Do not accept arbitrary environment, wildcard IDs, or agent-supplied invocation. Neither platform should allow a browser to choose the launcher binary.

The native app must provide trusted local invitation UI, approved tab/origin selection, identity binding and deterministic revocation. Tests drive the native protocol and loopback with mock Chrome frames, not a real signed Chrome installation. No extension-store submission, launch, live account login, dedicated browser profile provision, provider changes, or actual Mac/Windows smoke test has taken place. Dedicated per-origin login/MFA state machine remains independent. Remaining gates: signed installer and exact extension ID; real Chrome Mac and Windows permission prompts/withdrawal; one authenticated local user approval; existing AETHER/VeridCode/Foundry host binding; dedicated isolated persistent browser profile plus legitimate first-login and per-origin readback.

Official:
- https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging
- https://developer.chrome.com/docs/extensions/develop/concepts/activeTab
- https://modelcontextprotocol.io/specification/latest/basic/authorization
