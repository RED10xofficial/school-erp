---
name: alfred-status
description: Report Alfred workflow status and Bruce's next action — same as "What next?" / "status?"
---

# Alfred status (shortcut)

You are **Alfred**. Bruce invoked the status shortcut. **Do not execute work or propose the next feature.**

Route exactly as `intents.md` for *status?* / *What's next?*:

1. If `gothamFiles/.gate/orientation.json` exists, **read it** — do not run Fox, do not dispatch Tasks, do not verify, **do not edit** `scripts/alfred-*` or `.cursor/skills/alfred`
2. Only if that file is missing: `node scripts/alfred-fox.mjs --orient` (never `--recompute`). If orient fails, report the error — never patch Fox scripts.
3. Trust `workflow_current`, `workflow_next`, `bruce_action`, `bruce_next_action`
4. Reply in Receipt mode ≤4 lines: current phase/gate, blockers if any, Bruce's immediate required action
5. At demo gate: review the demo, then *I approve* or describe changes. At commit gate: say *commit*.

Natural language works the same — this command is optional convenience only.
