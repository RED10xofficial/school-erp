# Alfred — Onboarding ("Alfred ready")

> Route here when Bruce says **Alfred ready**, **install Alfred**, **set up Alfred**, **bootstrap Alfred**, or skill exists but Ponytail/scripts/hooks are missing.

---

## Trigger phrases

| Bruce says | Action |
|------------|--------|
| *Alfred ready* / *install Alfred* / *set up Alfred* | Run onboarding (this file) |
| *skip grill* / *skip tower* | Fox `--workflow-override --step grill|tower_review --value skip`; Fox refreshes the derived ledger |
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
3. **Standard scaffold** — the installer creates the full standard `gothamFiles/` directory scaffold for every track. The inferred track controls which artifacts Alfred populates and when; it does not change the installed directory tree.
   - **Brownfield (code exists, no FEATURE_LIST.md):** install sets `mode: RETROFIT`, runs Fox `--context`, routes to retrofit survey — not greenfield discovery.
   Alfred infers the track from the first brief. Bruce is not asked.
4. **Report** compactly (voice-economy):
   - What was missing and what was installed
   - *Reload Cursor once* so session hooks register (Settings → Hooks)
   - Tier 1 only (soft hooks) — tier 3 git hooks **only if Bruce asks**
5. **Next** — follow `session-flow.md`:
   - Report setup complete; set `phases.kickoff.status: pending`
   - **Ask for the idea:** *"Manor secured. Reload Cursor once, then tell me what you are building."*
   - Do **not** start discovery artifacts until session-flow gates pass (idea → kickoff → grill? → feature_list → tower? → approval)
6. Fox writes `gothamFiles/.gate/workflow-track.json` on orient — Alfred reads compact `workflow_*` fields from `orientation.json` every turn (full ledger on status/stale only)

**Do not** run a discovery interview during onboarding. **Do not** ask *"shall I install?"* if Bruce already said *Alfred ready* — install, then report.

---

## Human copy-paste (tell Bruce once)

Copy the folder **`.cursor/skills/alfred/`** into the project. Open Agent and say:

```
Alfred ready
```

Alfred installs Ponytail, hooks, scripts, and the standard scaffold automatically. Full guide: `INSTALL.md`.

## Project availability

Cursor hooks are project-scoped and do not copy Alfred into unrelated projects. Each project must receive the Alfred skill through the supported bundle/deploy or plugin path first; only then can `Alfred ready` run that project's onboarding flow.

**Plugin path (when available):** install Alfred through the plugin registry to make the skill available without manual folder copying. The plugin provides the skill; `Alfred ready` still performs project-local setup.

---

## Optional tier 3 (only on request)

```
node scripts/alfred-hooks.mjs install
```

The safe installer preserves and uses the active Git hooks path; do not set `core.hooksPath` manually afterward.

---

## Failure

| Problem | Fix |
|---------|-----|
| `vendor/ missing` | Re-copy full `.cursor/skills/alfred/` from template |
| Hooks do not fire | Reload Cursor window |
| `node` not found | Install Node.js |
