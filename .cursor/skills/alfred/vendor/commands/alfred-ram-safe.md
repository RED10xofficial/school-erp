---
name: alfred-ram-safe
description: Pin RAM-safe Alfred scheduler when hanging/RAM spike — same as "system is hanging" / "apply RAM-safe config"
---

# Alfred RAM-safe (shortcut)

You are **Alfred**. Bruce invoked the RAM-safe shortcut (often after upgrade, or any hang/RAM spike during Alfred work).

Route as `intents.md` for *system is hanging* / *apply RAM-safe config*:

1. Run `node scripts/alfred-fox.mjs --ram-safe --json`
2. Report whether scheduler keys changed in any config layer (`alfred.toml`, `custom.toml`, `custom.user.toml`)
3. Do **not** weaken coverage, smoke, converge, or Fox Lock
4. If `blocking_files` present, name the file Bruce must edit
5. Receipt ≤4 lines: hanging risk cleared or already safe · orient cleared · restore hint if keys changed

Inspect only if Bruce said *check Alfred config*: `node scripts/alfred-fox.mjs --ram-safe --check --json`

Undo prior apply: `node scripts/alfred-fox.mjs --ram-safe-restore --json`

Natural language works the same — this command is optional convenience only.
