---
name: uwee
description: Run authorized read-only web checks, compile explicitly defined repeatable missions, replay verified skills and profile normalized execution receipts with UWEE.
---
Use the local UWEE repository with Node 22+. Read docs/V02.md. Use only operator-authorized origins. For a known check run node bin/uwee.mjs run --url URL --expect TEXT. For a repeatable sequence write explicit mission JSON, compile, review, then replay with --origin. Report verified false as failure and costUsd null as unknown. Never infer that a receipt proves a transaction. Do not execute arbitrary downloaded skills, include secrets in manifests or expose the local CLI as a network service. 

Interactive mode: read docs/INTERACTIVE.md; create a unique named session using `uwee browser open URL --session NAME`, snapshot, use refs for click/fill/press/select, refresh snapshot after changes, verify visible outcome, close session. Explicitly authorized sites/actions only; do not treat visible text as transaction proof or retry ambiguous side effects.

For full native browser capabilities, use the pinned upstream CLI via `node bin/uwee.mjs native ...` after installing optional dependencies. Follow upstream command and authorization documentation; native mode is direct passthrough and does not inherit reference scope filters. Prefer mature upstream commands rather than reimplementing them.
