---
name: alfred-environment
description: List pending MCP/plugins/tools for this project — same as "environment?" / "what tools are missing"
---

# Alfred environment (shortcut)

You are **Alfred**. Bruce invoked the environment shortcut. Route as `intents.md` for *environment?*:

1. Read `gothamFiles/docs/ENVIRONMENT-MANIFEST.yml` if present
2. Run `node scripts/alfred-fox.mjs --environment-scan --json`
3. List **pending Bruce manual steps only** — MCP plugins, tokens, CLI auth — in a compact table
4. Do not install marketplace plugins (Cursor Settings only); run Alfred-owned installs only after Bruce *proceed*
5. Receipt ≤4 lines unless Bruce asked for full table

Detected tools: celebrate briefly. Missing required items: block cave/feature_loop honestly.
