# Alfred — portable install bundle

**Bat-Loop** — loop engineering with the Batman cast. Copy `alfred/` into any project, run deploy once, reload Cursor.

Copy the `alfred/` folder into any project, run deploy once, reload Cursor — the workspace is Gotham.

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

   Deploy will:
   - Copy all bundled skills (`.cursor/skills/*`, `.agents/skills/*`) into the project
   - Run `install.mjs --install` (rule harness, hooks, scripts, `gothamFiles/`)
   - **Remove the `alfred/` folder** — packaging only; nothing needed stays there

   Other project root:

   ```bash
   node deploy.mjs --target /path/to/other-project
   ```

3. Reload Cursor once, then in Agent:

   ```
   Alfred ready
   ```

## Bundled skills

| Path | Skill |
|------|-------|
| `.cursor/skills/alfred/` | Alfred loop butler (main) |
| `.cursor/skills/impeccable/` | Slop detector + pre-edit hook |
| `.cursor/skills/production-readiness/` | Solstice production-readiness skill |
| `.agents/skills/caveman/` | Token-efficient communication mode |

## What persists after deploy

| Location | Purpose |
|----------|---------|
| `.cursor/skills/*` | All bundled Cursor skills |
| `.agents/skills/*` | All bundled agent skills |
| `.cursor/rules/` | Rule harness — always-on + stack-conditional |
| `.cursor/hooks/` | Session hooks |
| `scripts/alfred-*.mjs` | Bat-computer, Fox, gates |
| `gothamFiles/` | Docs, gates, approvals |
| `project-status.yml` | Loop state (created if missing) |

The root `alfred/` folder does **not** persist in target workspaces — that is intentional. In the **Alfred source project** (has `scripts/alfred-build-bundle.mjs`), `alfred/` is kept for copying to other repos.

## deploy.mjs options

| Flag | Effect |
|------|--------|
| *(none)* | Target = parent of `alfred/`; install; remove bundle in target workspaces |
| `--target <path>` | Install into a different project root |
| `--copy-only --acknowledge-incomplete` | Copy skills only; incomplete until `install.mjs --install` wires required runtime assets |
| `--keep-bundle` | Install but leave `alfred/` in place |
| `--check` | Print paths; no changes |

## Rebuild this bundle (from Alfred source repo)

```bash
node scripts/alfred-build-bundle.mjs
```

## Manual install (no deploy bundle)

Copy only `.cursor/skills/alfred/` into the project, then:

```bash
node .cursor/skills/alfred/install.mjs --install
```

Or say **Alfred ready** in Agent — Alfred runs install for you. If a leftover `alfred/` bundle exists, install removes it.

## Verify

```bash
node .cursor/skills/alfred/install.mjs --check
```

## Docs

- [HOW-TO-INSTALL.md](./HOW-TO-INSTALL.md) — step-by-step install guide
- Install: `.cursor/skills/alfred/INSTALL.md`
- Day-to-day: `.cursor/skills/alfred/HOW-TO-USE.md`
- Cookbook: `.cursor/skills/alfred/COOKBOOK.md` — cast, greenfield, brownfield, Bat-Loop, Fox, **design sample prompts** (§18.16b)
