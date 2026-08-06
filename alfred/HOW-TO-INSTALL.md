# How to install Alfred

Copy the `alfred/` folder into any project root, run deploy once, reload Cursor — Gotham is ready.

## Quick start

1. Drop this folder at the project root:

   ```
   your-project/
     alfred/          ← this bundle (removed automatically after deploy)
   ```

2. From inside `alfred/`:

   ```bash
   node deploy.mjs
   ```

3. **Reload Cursor** once (Settings → reload window, or restart Cursor).

4. In Agent, say:

   ```
   Alfred ready
   ```

## What `node deploy.mjs` does (no flags)

| Step | Action |
|------|--------|
| 1 | **Target** = parent folder (the project that contains `alfred/`) |
| 2 | **Copy all skills** — every bundled skill into the workspace |
| 3 | **Run install** — `install.mjs --install` wires rules, hooks, scripts, `gothamFiles/` |
| 4 | **Delete bundle** — `alfred/` removed in target workspaces only (kept in Alfred source project) |
| 5 | **Reload Cursor** — then say *Alfred ready* |

### Skills copied

| Bundle path | Installed to |
|-------------|--------------|
| `.cursor/skills/alfred/` | `.cursor/skills/alfred/` |
| `.cursor/skills/impeccable/` | `.cursor/skills/impeccable/` |
| `.cursor/skills/production-readiness/` | `.cursor/skills/production-readiness/` |
| `.agents/skills/caveman/` | `.agents/skills/caveman/` |

### What install wires up

- **Rule harness** → `.cursor/rules/` — always-on (Ponytail, Alfred voice, code-structure, secrets, gate-honesty, generated alfred-project) + stack-conditional (Tailwind, React, API, Graphify when detected)
- Session hooks → `.cursor/hooks.json` + `.cursor/hooks/`
- Bat-computer scripts → `scripts/alfred-*.mjs`
- `gothamFiles/` directory tree (if missing)
- `project-status.yml` (if missing)
- Impeccable slop hook (if not already present)

## Deploy options

| Flag | Effect |
|------|--------|
| *(none)* | Target = parent of `alfred/`; install; **remove** `alfred/` |
| `--target <path>` | Install into a different project root |
| `--copy-only --acknowledge-incomplete` | Copy skills only; required rules, hooks, runtime scripts, and dependencies remain missing until `install.mjs --install` |
| `--keep-bundle` | Install but **leave** `alfred/` in place |
| `--check` | Print paths; no changes |

### Examples

```bash
# Install into parent project (default)
node deploy.mjs

# Preview only — no changes
node deploy.mjs --check

# Install here but keep the bundle folder
node deploy.mjs --keep-bundle

# Install into another project
node deploy.mjs --target /path/to/other-project
```

## What persists after deploy

| Location | Purpose |
|----------|---------|
| `.cursor/skills/alfred/` | Skill, playbooks, `install.mjs`, `vendor/` |
| `.cursor/skills/impeccable/` | Slop detector + pre-edit hook |
| `.cursor/skills/production-readiness/` | Solstice production-readiness skill |
| `.agents/skills/caveman/` | Token-efficient communication mode |
| `.cursor/rules/` | Rule harness — always-on + stack-conditional (see COOKBOOK §5) |
| `.cursor/hooks/` | Session hooks |
| `scripts/alfred-*.mjs` | Bat-computer, Fox, gates |
| `gothamFiles/` | Docs, gates, approvals |
| `project-status.yml` | Loop state |

The root `alfred/` folder does **not** persist in target workspaces — that is intentional. In the **Alfred source project** (has `scripts/alfred-build-bundle.mjs`), `alfred/` is kept for copying to other repos.

## Verify install

```bash
node .cursor/skills/alfred/install.mjs --check
```

## Manual install (no deploy bundle)

Copy only `.cursor/skills/alfred/` into the project, then:

```bash
node .cursor/skills/alfred/install.mjs --install
```

Or say **Alfred ready** in Agent — Alfred runs install for you.

## Rebuild this bundle (source repo only)

When Alfred skills change in the source repo:

```bash
node scripts/alfred-build-bundle.mjs
```

## More docs

- [README.md](./README.md) — bundle overview
- `.cursor/skills/alfred/INSTALL.md` — install reference (after deploy)
- `.cursor/skills/alfred/HOW-TO-USE.md` — day-to-day guide (after deploy)
- `.cursor/skills/alfred/COOKBOOK.md` — full cookbook: cast, greenfield, brownfield, Bat-Loop, design sample prompts §18.16b (after deploy)
