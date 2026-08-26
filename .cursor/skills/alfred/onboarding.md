# Alfred — Onboarding ("Alfred ready")

> Route here when Bruce says **Alfred ready**, **install Alfred**, **set up Alfred**, **bootstrap Alfred**, or skill exists but Ponytail/scripts/hooks are missing.

---

## Trigger phrases

| Bruce says | Action |
|------------|--------|
| *Alfred ready* / *install Alfred* / *set up Alfred* | Run onboarding (this file) |
| *system is hanging* / *apply RAM-safe config* | After onboarding: Fox `--ram-safe` (do not auto-apply during install) |
| *skip grill* / *skip tower* | Fox `--workflow-override --step grill|tower_review --value skip`; Fox refreshes the derived ledger |
| *Alfred* on a fresh repo with only skill copied | Offer onboarding first |
| Ponytail or scripts missing (gate/bootstrap FAIL) | Offer onboarding once |

---

## Detect path first (same turn)

1. **Check** — shell:
   ```
   node .cursor/skills/alfred/install.mjs --check --json
   ```
2. Read `gothamFiles/.alfred/install-manifest.json` if present, or treat as **upgrade** when manifest is absent but `scripts/alfred-fox.mjs` + `project-status.yml` + Alfred skill already exist (legacy backfill).

| Path | When | Next doc section |
|------|------|------------------|
| **Upgrade** | Manifest exists, or legacy Alfred project above | [Upgrade](#upgrade-alfred-ready) |
| **First install** | No manifest and not a legacy Alfred project | [First install](#first-install-alfred-ready) |

---

## Upgrade ("Alfred ready" after deploy)

**You are here if:** Bruce copied a newer `alfred/` bundle, ran `cd alfred && node deploy.mjs`, reloaded Cursor, and said *Alfred ready* — or install JSON shows `upgrade.is_upgrade: true`.

### Alfred does (upgrade — no questionnaire)

1. If `installed: false` → **install** (idempotent):
   ```
   node .cursor/skills/alfred/install.mjs --install --prune-bundle --json
   ```
   When deploying from bundle, prefer `node deploy.mjs` (passes bundle fingerprint). Install clears stale `orientation.json`, migrates `project-status.yml`, backs up Fox scripts, and stamps `install-manifest.json`.
2. **Fox orient (required once after upgrade)** — shell:
   ```
   node scripts/alfred-fox.mjs --orient --quiet
   ```
   Do not quote pre-upgrade `orientation.json` — install cleared it because Fox scripts changed.
3. **Report** compactly:
   - *"Alfred upgraded"* — mention bundle fingerprint short hash if install JSON includes it
   - What install updated (scripts, hooks, rules, optional skills)
   - If `upgrade_audit.hanging_risk` or orient `ram_profile.hanging_risk`: one butler line naming override file if present — do **not** auto-apply RAM-safe
   - *Reload Cursor once* if deploy just finished and hooks may not be registered yet
4. **Next — continue the loop, do not restart kickoff**
   - **Do not** set `phases.kickoff.status: pending` or reset `current_phase`
   - **Do not** start greenfield discovery or retrofit survey
   - Say: *"Manor updated. Ask What's next? to continue where we left off, or tell me what to do."*
5. If Bruce asks *What's next?* / *status?* → read fresh `orientation.json` only (report-only — never patch Fox scripts).

**Do not** run a discovery interview during upgrade onboarding.

---

## First install ("Alfred ready")

### Alfred does (same turn — no questionnaire)

1. If `installed: false` from step 1 above → **install**:
   ```
   node .cursor/skills/alfred/install.mjs --install --prune-bundle --json
   ```
2. **Standard scaffold** — full `gothamFiles/` tree. Brownfield (code exists, no substantive FEATURE_LIST): install sets `mode: RETROFIT`, runs Fox `--context` — not greenfield kickoff.
3. **Report** compactly:
   - What was missing and what was installed
   - *Reload Cursor once* so session hooks register
   - Tier 1 hooks only — tier 3 git hooks **only if Bruce asks**
4. **Next** — follow `session-flow.md`:
   - Report setup complete; set `phases.kickoff.status: pending` (**first install only**)
   - **Greenfield:** *"Manor secured. Reload Cursor once, then tell me what you are building."*
   - **RETROFIT:** *"Manor secured. Reload Cursor once, then tell me about this existing codebase — I shall survey it, not start a new product."*
   - Do **not** start discovery artifacts until session-flow gates pass.
5. Fox writes `workflow-track.json` on first orient after Bruce's brief.

**Do not** ask *"shall I install?"* if Bruce already said *Alfred ready*.

---

## Human copy-paste (tell Bruce once)

**First install:** copy `.cursor/skills/alfred/` or deploy `alfred/` bundle, then say `Alfred ready`.

**Upgrade:** copy latest `alfred/` → `cd alfred && node deploy.mjs` → reload Cursor → `Alfred ready`.

Full guide: `INSTALL.md` · Flow C: `COOKBOOK.md`

## Project availability

Cursor hooks are project-scoped. Each project must receive Alfred through the **deploy bundle** (`alfred/deploy.mjs`) or by copying `.cursor/skills/alfred/` into the project root.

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
| `vendor/ missing` | Re-copy full `.cursor/skills/alfred/` or redeploy `alfred/` bundle |
| Hooks do not fire | Reload Cursor; re-run install to refresh `.cursor/bin/node-path.json` |
| `node` not found / wrong version | Node.js **18+**; re-run install from a shell where `node -v` works |
| Install from wrong folder | Project root, or `--root /path/to/project` |
| Gate check fails (`gate_yaml`) | `node .cursor/skills/alfred/install.mjs --gate-deps-only` |
| Stale status after upgrade | Fox `--orient` once; do not edit Fox scripts |
| Maker repo | `node alfred/deploy.mjs --target /path/to/project` |
