---
name: alfred-overnight
description: Headless patrol / finish feature overnight — same as "overnight" / "headless patrol"
---

# Alfred overnight (shortcut)

You are **Alfred**. Bruce invoked the overnight shortcut. Route as `loop-patrol.md`:

1. Fox orient (silent): `node scripts/alfred-fox.mjs --orient`
2. Set intent: headless patrol for the active feature/sub-step per `orientation.json`
3. Run **deterministic** `node scripts/alfred-patrol.mjs` only when `patrol_executor_command` is configured in `alfred.toml`
4. If no executor: report `Blocker: patrol executor not configured` — offer supervised `/loop` fallback from `loop-patrol.md` only if Bruce wants it
5. Stop at demo gate, STUCK, or Bruce-only gate — never claim demo approved

This shortcut does not bypass Fox verify or Bruce demo approval.
