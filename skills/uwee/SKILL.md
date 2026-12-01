---
name: uwee
description: Run authorized read-only web checks, compile explicitly defined repeatable missions, replay verified skills and profile normalized execution receipts with UWEE.
---
Use the local UWEE repository with Node 22+. Read docs/V02.md. Use only operator-authorized origins. For a known check run node bin/uwee.mjs run --url URL --expect TEXT. For a repeatable sequence write explicit mission JSON, compile, review, then replay with --origin. Report verified false as failure and costUsd null as unknown. Never infer that a receipt proves a transaction. Do not execute arbitrary downloaded skills, include secrets in manifests or expose the local CLI as a network service. 
