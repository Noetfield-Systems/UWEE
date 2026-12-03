# External agent installation — 0.4.1 candidate

Local, single-operator execution. Requires Node 22+ and a supported native upstream platform. No remote hosting, OAuth, multi-tenant isolation, or unattended external agent claim.

## Install

```sh
npm install --global github:Noetfield-Systems/UWEE
# Linux (system browser libraries may require sudo):
uwee setup --with-deps
# macOS: use uwee setup instead
uwee doctor
uwee native --version
```

Use a tagged commit when available. The acceptance job installs an npm tarball in an empty global prefix, not a source checkout. GitHub installation remains a documented path, not a separately tested channel. Upstream agent-browser 0.45.0 is pinned and Apache-2.0; UWEE is MIT. See [upstream reuse](UPSTREAM.md).

## Connect a compatible local agent

For a stdio MCP client that accepts command/args configuration, register the following in its local MCP settings (use the absolute path from `command -v uwee` if GUI PATH differs):

```json
{"mcpServers":{"uwee":{"command":"uwee","args":["mcp"]}}}
```

For Codex CLI, the equivalent local configuration is:

```toml
[mcp_servers.uwee]
command = "uwee"
args = ["mcp"]
```

These are configuration examples, not claims that particular vendor clients were exercised. The acceptance harness is a separate stdio JSON-RPC client that negotiates, lists tools (including pagination), invokes upstream tools and verifies failure responses. Use the CLI if your client cannot launch local stdio processes; do not give a remote-only client a fictitious HTTP endpoint.

Agent sequence: load `uwee native skills get core`; choose a unique session; open an operator-authorized page; snapshot; act on a fresh reference or selector; independently read back the outcome; close. Upstream owns the tools and browser. Native/MCP passthrough does not inherit UWEE capsule origin checks.

## Routing and evidence

Use an operator-authored read-only capsule for documented authorized HTTP endpoints and same-origin exact-value browser fallback. See [capsules](CAPSULES.md). HTTP 401/403 terminates routing; do not bypass denial via browser. HTTP status, native exit code, timeout and verification mismatch are distinguished where available. Unknown cost remains null. The capsule is not a write-replay mechanism. For explicitly authorized writes use named native/MCP operations, verify persisted state through a separate read channel, and do not retry ambiguous side effects.

## Acceptance

Run `node acceptance/external.mjs` from the repository. The script installs the packed package, sets up Chrome, runs doctor, checks API routing/fallback/denial, connects a separate MCP client, changes and restores a server-backed isolated loopback QA record, verifies via independent HTTP and CLI reload, and reads SourceA (with BuildWorkflow and Earnloop as alternate live targets) without writing to either. The browser navigation failure, if any, remains in the receipt. The harness polls independent QA readback after each click without repeating the write. It emits platform-specific JSON receipts even on failure. The GitHub Actions workflow publishes them as artifacts, together with the tested package tarball on success. On a verified main push, the same workflow publishes the tagged GitHub release with the two receipts and tested package. A green run is required for a verified platform claim; no human-client connection or hosted write is inferred from the fixture.

Live acceptance requires independently successful HTTP status and browser-visible product content; gateway/error pages never count as successful product reads.
