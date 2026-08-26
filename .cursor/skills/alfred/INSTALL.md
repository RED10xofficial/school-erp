# Install Alfred

## Option A — deploy bundle (recommended for new projects)

1. Copy the **`alfred/`** folder into your project root.
2. Run:

   ```bash
   cd alfred && node deploy.mjs
   ```

   **Windows (PowerShell):** `cd alfred; node deploy.mjs`

   Requires **Node.js 18+**. Install from the **project root** (or run deploy from inside `alfred/` — target is the parent folder).

   Deploy copies the skill, runs install, then **removes `alfred/`** (packaging only). If the folder is busy (Cursor watcher / macOS cwd), removal is scheduled after deploy exits. Delete `alfred/` from the project root if it remains. A leftover `scripts/alfred-build-bundle.mjs` in a client project does **not** keep the satchel.

3. Reload Cursor once, then say **Alfred ready** in Agent.

---

## Option B — copy skill folder only

Copy **`.cursor/skills/alfred/`** into your project (merge with existing `.cursor/` if you have one).

That folder includes everything needed to bootstrap the rest.

### Say this in Cursor Agent

```
Alfred ready
```

Alfred will install:

- **Rule harness** (always-on): Ponytail, Alfred voice, code-structure, secrets-safety, gate-honesty, generated `alfred-project.mdc`
- **Stack rules** (when detected): Tailwind, React patterns, API contracts, Graphify — globs only; pruned if stack changes
- Cursor hooks (tier 1 — soft reminders)
- Bat-computer scripts (`scripts/alfred-*.mjs`)
- `gothamFiles/` directory tree
- Starter `project-status.yml` (if missing)
- Removes leftover `alfred/` deploy bundle if present

Refresh project rule after stack lock: `node scripts/alfred-fox.mjs --ide-rules`

Then **reload Cursor** once (hooks need a fresh session).

---

## Updating Alfred in an existing project

Install **merges missing `alfred.toml` keys only**. On upgrade, install prints a **scheduler audit** when `max_parallel_tasks = 0` or similar hanging-risk settings are present — say *system is hanging* / *apply RAM-safe config* to fix (Alfred does not auto-apply).

1. Copy the latest portable **`alfred/`** folder into the project root.
2. Run `cd alfred && node deploy.mjs`. (Skill-folder-only: `node .cursor/skills/alfred/install.mjs --install --prune-bundle` from the project root.)
3. Reload Cursor once. If `alfred/` is still there after a few seconds, delete it from the project root. If `scripts/alfred-build-bundle.mjs` exists in a client repo, delete that file too — it is maker-only.
4. Say **Alfred ready**.
5. If the machine hangs or RAM spikes, say:

```
System is hanging — can you do the needful
```

or `Apply RAM-safe config`. Alfred inspects merged config and pins RAM-safe **scheduler** keys in every layer (coverage / smoke / converge stay on in `alfred.toml`).

**Windows / Cursor:** close extra agent tabs → reload Cursor → if RAM pegged, end stray `node` in Task Manager → then RAM-safe above.

Inspect without changing:

```
Check my Alfred config after upgrade
```

Status / *What's next?* is report-only — do not edit `scripts/alfred-*`. Redeploy if those scripts were patched.

---

## Manual install (optional)

```bash
node .cursor/skills/alfred/install.mjs --install
node .cursor/skills/alfred/install.mjs --check
```

Requires **Node.js 18+**. Package manager: yarn, pnpm, or npm (lockfile at repo root selects the PM for gate-core deps in `scripts/`). `--check` verifies gate-core yaml deps (`scripts/node_modules/yaml`), hook launcher (`.cursor/hooks/alfred-node-launch.mjs`, `node-path.json`), and that Alfred hooks route through the launcher — not just `package.json`.

Gate deps failed but everything else installed?

```bash
node .cursor/skills/alfred/install.mjs --gate-deps-only
```

---

## Platform matrix

| Environment | Requirement |
|-------------|-------------|
| **All** | Node.js **18+** on PATH in the same environment Cursor uses (`node --version`) |
| **Windows** | PowerShell: `cd alfred; node deploy.mjs` — run from project root for manual install |
| **macOS / Linux** | nvm/fnm: install captures Node path for hooks — re-run install after switching Node versions |
| **pnpm monorepo** | Install Alfred at the **repo root** (where `pnpm-lock.yaml` lives), not only the app subfolder |
| **Linux Snap/Flatpak Cursor** | Ensure `node` resolves in Cursor’s terminal — hooks cannot run if GUI PATH omits Node |
| **WSL** | Install inside the WSL repo you open in Cursor — do not mix Windows path + WSL workspace |
| **Deploy bundle (Option A)** | Ships Impeccable — **no `npx`** required |
| **Skill-only (Option B)** | May call `npx impeccable` — requires network; prefer deploy bundle for offline/CI |

**Upgrade detection:** only projects with `gothamFiles/.alfred/install-manifest.json` are treated as upgrades — **except legacy backfill** (Fox + `project-status.yml` + skill present but no manifest yet). Install records `bundle_fingerprint` from `alfred/bundle-sync.json`, clears stale `orientation.json`, and syncs skill files from the deploy bundle when present.

After upgrade deploy: reload Cursor → **Alfred ready** → onboarding runs the **upgrade path** (Fox `--orient` once, continue loop — do not reset kickoff). See `onboarding.md` and Flow C in `COOKBOOK.md`.

---

## Already in a template repo?

```bash
node scripts/alfred-bootstrap.mjs
```

Same result — bootstrap delegates to the skill installer.

---

## Next

Describe your project in plain English, or say **Alfred** for kickoff.

Full guide: [HOW-TO-USE.md](./HOW-TO-USE.md)
