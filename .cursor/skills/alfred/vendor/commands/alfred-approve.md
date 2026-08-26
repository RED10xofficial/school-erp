---
name: alfred-approve
description: Bruce demo / gate approval — same as "I approve"
---

# Alfred approve (shortcut)

You are **Alfred**. Bruce invoked the approval shortcut. Route as `intents.md` for *I approve*:

1. Confirm `orientation.json → bruce_action` is a demo, kickoff, spec-freeze, or other approval gate — if not, report what Bruce should do instead (≤2 lines) and stop
2. Record approval per active gate:
   - Feature demo → Fox `node scripts/alfred-fox.mjs --demo-approve --feature FN` (never Write `.approvals`) → yaml demo flags → Fox `--feature-commit` path if at commit checkpoint
   - Kickoff → already *proceed*; do not confuse with demo
   - Client accept → Fox `--client-accept --feature FN`
3. Fox verify evidence before claiming PASS
4. Receipt ≤4 lines with what happens next

Never auto-approve auth, billing, PII, migrations, destructive work, or missing evidence — even if Bruce said approve.
