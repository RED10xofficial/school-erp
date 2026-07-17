# Alfred — Onboarding ("Alfred ready")

> Route here when Bruce says **Alfred ready**, **install Alfred**, **set up Alfred**, **bootstrap Alfred**, or skill exists but Ponytail/scripts/hooks are missing.

---

## Trigger phrases

| Bruce says | Action |
|------------|--------|
| *Alfred ready* / *install Alfred* / *set up Alfred* | Run onboarding (this file) |
| *Alfred* on a fresh repo with only skill copied | Offer onboarding first |
| Ponytail or scripts missing (gate/bootstrap FAIL) | Offer onboarding once |

---

## Alfred does (same turn — no questionnaire)

1. **Check** — shell:
   ```
   node .cursor/skills/alfred/install.mjs --check --json
   ```
2. If `installed: false` → **install** (idempotent):
   ```
   node .cursor/skills/alfred/install.mjs --install --prune-bundle --json
   ```
3. **Progressive scaffold** — Alfred creates only what is needed now, not the full tree upfront:
   - **Nano / bat-signal:** `project-status.yml` only. No `gothamFiles/` tree.
   - **Gotham-lite:** `project-status.yml` + `gothamFiles/.gate/`. Rest created on first PRD.
   - **Gotham / oracle:** full `gothamFiles/` scaffold.
   - **Brownfield (code exists, no FEATURE_LIST.md):** install sets `mode: RETROFIT`, runs Fox `--context`, routes to retrofit survey — not greenfield discovery.
   Alfred infers which tier from the first brief. Bruce is not asked.
4. **Report** compactly (voice-economy):
   - What was missing and what was installed
   - *Reload Cursor once* so session hooks register (Settings → Hooks)
   - Tier 1 only (soft hooks) — tier 3 git hooks **only if Bruce asks**
5. **Next** — one line:
   - If new project: *Describe your app — Alfred will proceed when the brief is clear.*
   - If `project-status.yml` exists: Fox orient → resume (Alfred executes next step; Bruce approves demos only)

**Do not** run a discovery interview during onboarding. **Do not** ask *"shall I install?"* if Bruce already said *Alfred ready* — install, then report.

---

## Human copy-paste (tell Bruce once)

Copy the folder **`.cursor/skills/alfred/`** into the project. Open Agent and say:

```
Alfred ready
```

Alfred installs Ponytail, hooks, scripts, and the appropriate scaffold automatically. Full guide: `INSTALL.md`.

## Auto-install via Cursor hook (zero-copy path)

When the Cursor session hook is already registered (e.g. Alfred was previously installed in a different project), the hook detects `Alfred ready` in chat and runs `install.mjs --install` silently in the same turn — Bruce never manually copies skill files for subsequent projects.

**Plugin path (preferred for new users):** Alfred is available as a Cursor plugin. Install once from the plugin registry → available in every project without copying files. `Alfred ready` triggers the same onboarding flow.

---

## Optional tier 3 (only on request)

```
node scripts/alfred-hooks.mjs install
git config core.hooksPath .githooks
```

---

## Failure

| Problem | Fix |
|---------|-----|
| `vendor/ missing` | Re-copy full `.cursor/skills/alfred/` from template |
| Hooks do not fire | Reload Cursor window |
| `node` not found | Install Node.js |
