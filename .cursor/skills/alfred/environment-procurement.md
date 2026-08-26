# Alfred — Environment procurement (MCP, plugins, rules, commands)

> Read at **architecture** after **skill manifest is approved** (`skill-procurement.md` complete).
> Fox writes `gothamFiles/.gate/environment-procurement-plan.md` when skills are approved — Alfred executes it, does not skip.
> Canonical record: **`gothamFiles/docs/ENVIRONMENT-MANIFEST.yml`**

---

## Why this exists

Skills cover *how to code the stack*. Environment procurement covers everything else the loop needs:

| Category | Examples |
|----------|----------|
| **MCP servers** | Context7, browser, GitLab, Figma, shadcn, **Cloudflare**, **AWS** (when `devops_required`) |
| **Cursor plugins** | Alfred plugin, Context7 plugin |
| **Rules** | Ponytail, Alfred voice, code-structure, secrets, gates (always); Tailwind/React/API/Graphify (stack-conditional) |
| **Hooks** | Tier 1 session hooks (installed); tier 3 git hooks (optional) |
| **Commands** | Bat-computer scripts (`scripts/alfred-*`); optional Alfred slash commands (`.cursor/commands/alfred-*`) — same intents as natural language |
| **Agents** | Alfred Robin + reviewer defs (`.cursor/agents/`) — Task dispatch @-references when installed |
| **CLI / env** | `gh`, `glab`, Node version, `.env` secrets Bruce must set |
| **Tooling** | Codebase Memory MCP (CBM) — token-efficient structural code intelligence |

Without this pass, Alfred may assume MCP is available and fail silently on demo smoke or stale stack docs.

**Infra sizing (separate from tooling):** After architecture registry + NFR capacity profile exist, Alfred writes `gothamFiles/docs/INFRA-MANIFEST.yml` — replica counts, Redis/queue tiers, staging spike parity. See `playbook-architecture.md` § INFRA-MANIFEST and `templates/infra-manifest.yml.stub`. Environment procurement approves **tools**; infra manifest sizes **runtime** from Bruce's scale answers.

**Scaling forecast (forward horizon):** When `devops_required`, Alfred also writes `gothamFiles/docs/SCALING-FORECAST.md` — when to add cache, move Lambda→ECS, introduce queue/Kafka, extract services — with **Δ $/mo** and Bruce alert timing. See `scaling-forecast.md` and `gothamFiles/specs/SCALING-FORECAST.md`.

---

## When Alfred runs this

| Phase | Action |
|-------|--------|
| **Architecture** (after skill manifest approved) | Execute plan → present table → Bruce *proceed* → install Alfred-owned items → write manifest |
| **Before cave / feature_loop** | `environment_manifest.status: approved` — Gatekeeper FAIL if missing |
| **Resume** | Read manifest; offer to refresh detection if stack or CICD changed |

**Never** start `feature_loop` until environment manifest is approved (same gate family as skill manifest).

---

## Procedure (Alfred — every greenfield / retrofit with stack)

```
1. Read gothamFiles/.gate/environment-procurement-plan.md (Fox-generated)
2. Read gothamFiles/docs/SKILL-MANIFEST.yml — skills already procured
3. Run: node scripts/alfred-fox.mjs --environment-scan --json (optional — Fox detects workspace MCPs)
4. Present manifest table to Bruce — category, item, required?, install path, status
5. Wait for Bruce: *proceed* / *install* / *skip [id]*
6. For each item with install: alfred or alfred_on_approval:
   - alfred.install → node .cursor/skills/alfred/install.mjs --install (idempotent)
   - mcp.codebase-memory → `node scripts/alfred-fox.mjs --cbm-install --json` (downloads binary + `.cursor/mcp.json`)
   - rules.* → install.mjs copies always-on stubs; conditional rules from stack detection; regenerates alfred-project.mdc
   - hooks.tier3 → only if Bruce explicitly asked: node scripts/alfred-hooks.mjs install
7. For install: bruce_manual — give exact steps (Cursor Settings → MCP, marketplace plugin URL, env var name)
8. Write gothamFiles/docs/ENVIRONMENT-MANIFEST.yml (template: templates/environment-manifest.yml.stub)
8b. After manifest exists — Fox syncs live detection on every orient and on `--environment-scan`:
   - Updates `status: detected` / `installed` for rows already in the manifest
   - **Appends** new rows when Bruce installs MCP/plugins/agents later (never overwrites `skipped` / `bruce_manual_done`)
   - `detect_only` items (e.g. compound-engineering plugin) get `status: detected` when present
9. Update project-status.yml:
   - environment_manifest.status: approved
   - phases.architecture.environment_manifest: true
10. Log skipped optional items in manifest skipped[] with reason
```

**Receipt after completion:** one line listing installed vs Bruce manual vs already present.

---

## Install authority

| `install` value | Who acts |
|-----------------|----------|
| `alfred` | Alfred runs in same turn after Bruce *proceed* |
| `alfred_on_approval` | Alfred runs only after explicit Bruce yes for that item |
| `bruce_manual` | Alfred documents steps; Bruce confirms in manifest `bruce_confirmed: true` |
| `detect_only` | Fox reports present/missing; no install action |

**MCP and Cursor marketplace plugins cannot be installed by Alfred scripts** — Cursor user/project settings only. Alfred detects MCP via project `mcps/` folder, `.cursor/mcp.json`, and known ids in `~/.cursor/plugins/cache|local` — marks `status: detected` when present; otherwise `status: pending` + manual steps.

**Third-party plugins Bruce already installed:** Fox `--environment-scan` lists `installed_cursor_plugins` and `plugins_detected`. Alfred **uses** MCP tools and known plugin skills when detected (Context7, Cloudflare, Superpowers, Figma, etc.) per `context7.md` / `cloud-mcp.md` — honest manual fallback when absent.

---

## Standing orders

- **Never** mark `approved_by_bruce: true` without presenting the full table once.
- **Never** skip Context7 or browser MCP on UI projects without Bruce explicit *skip* logged in manifest.
- When `project.devops_required: true`, offer **Cloudflare** and **AWS** MCP rows in manifest (install: bruce_manual); Alfred uses them in platform_ops when detected.
- If Bruce says *skip all optional*: record each skip with reason; required items still block cave if missing.
- On *environment?* / *what tools do we need?*: read manifest + plan; summarize pending Bruce actions only.

---

## Codebase Memory MCP (CBM — recommended, all projects)

Fox adds `mcp.codebase-memory` to the environment plan at **architecture / environment procurement** for every project. **Never** offer at *Alfred ready* onboarding.

| Step | Alfred |
|------|--------|
| Orient | Silent `orientation.json → codebase_memory` (detected / configured / ready) |
| Environment procurement | Present row; explain token savings vs broad grep |
| Bruce *proceed* | `node scripts/alfred-fox.mjs --cbm-install --json` |
| Install fail | Receipt + retry; **`alfred.toml` unchanged** — never disable team policy on one machine's failure |
| Success | Set `codebase_memory_enabled = true`; manifest `installed`; **reload Cursor window** |
| Index once | Bruce says *index this project* in Agent chat (first session) |
| Context | When `codebase_memory.query_first: true`, use CBM MCP before broad grep on source trees |

**MCP wiring (cross-platform):** `.cursor/mcp.json` points at committed `scripts/alfred-cbm-launch.mjs` (Node launcher). Binary lives in gitignored `.cursor/bin/cbm/` per developer — **same mcp.json on Windows, Mac, and Linux** (no per-OS git conflicts).

**New clone:** teammate pulls committed `alfred.toml` + `mcp.json` + rule; orient / `install.mjs --check` shows `binary_missing_local` → run `--cbm-install` locally (downloads binary only; mcp.json unchanged).

**Skip:** Bruce *skip mcp.codebase-memory* → log in manifest `skipped[]`; set `codebase_memory_skipped = true` (team decision). Personal opt-out only: `gothamFiles/.alfred/custom.user.toml` (gitignored).

**Strict mode:** default `codebase_memory_strict = true` — hook blocks broad Grep/Glob on `src/` when CBM ready.

**RETROFIT:** offer before estate survey when CBM not ready — brownfield mapping is the biggest win.

---

## Fox artifacts

| File | Role |
|------|------|
| `gothamFiles/.gate/environment-procurement-plan.md` | Recommended items per stack/profile — generated on orient when skills approved |
| `gothamFiles/docs/ENVIRONMENT-MANIFEST.yml` | Approved record: every item, status, who installed, manual steps |
| `orientation.json → environment_procurement_plan[]` | Machine-readable plan for Alfred each turn |
| `orientation.json → environment_manifest_status` | pending / approved |

Full reference: `playbook-architecture.md` → Environment procurement · `reference.md` → Environment manifest
