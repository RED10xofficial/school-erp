# Alfred — Environment procurement (MCP, plugins, rules, commands)

> Read at **architecture** after **skill manifest is approved** (`skill-procurement.md` complete).
> Fox writes `gothamFiles/.gate/environment-procurement-plan.md` when skills are approved — Alfred executes it, does not skip.
> Canonical record: **`gothamFiles/docs/ENVIRONMENT-MANIFEST.yml`**

---

## Why this exists

Skills cover *how to code the stack*. Environment procurement covers everything else the loop needs:

| Category | Examples |
|----------|----------|
| **MCP servers** | Context7, browser, GitLab, Figma, shadcn |
| **Cursor plugins** | Alfred plugin, Context7 plugin |
| **Rules** | Ponytail, Tailwind, project-specific `.cursor/rules/` |
| **Hooks** | Tier 1 session hooks (installed); tier 3 git hooks (optional) |
| **Commands** | Bat-computer scripts, optional `/loop` patrol recipe |
| **CLI / env** | `gh`, `glab`, Node version, `.env` secrets Bruce must set |

Without this pass, Alfred may assume MCP is available and fail silently on demo smoke or stale stack docs.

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
   - rules.* → copy rule stub if plan lists one
   - hooks.tier3 → only if Bruce explicitly asked: node scripts/alfred-hooks.mjs install
7. For install: bruce_manual — give exact steps (Cursor Settings → MCP, marketplace plugin URL, env var name)
8. Write gothamFiles/docs/ENVIRONMENT-MANIFEST.yml (template: templates/environment-manifest.yml.stub)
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

**MCP and Cursor marketplace plugins cannot be installed by Alfred scripts** — Cursor user/project settings only. Alfred detects when `mcps/<server>/tools/` exists in the workspace and marks `status: detected`; otherwise `status: pending` + manual steps.

---

## Standing orders

- **Never** mark `approved_by_bruce: true` without presenting the full table once.
- **Never** skip Context7 or browser MCP on UI projects without Bruce explicit *skip* logged in manifest.
- If Bruce says *skip all optional*: record each skip with reason; required items still block cave if missing.
- On *environment?* / *what tools do we need?*: read manifest + plan; summarize pending Bruce actions only.

---

## Fox artifacts

| File | Role |
|------|------|
| `gothamFiles/.gate/environment-procurement-plan.md` | Recommended items per stack/profile — generated on orient when skills approved |
| `gothamFiles/docs/ENVIRONMENT-MANIFEST.yml` | Approved record: every item, status, who installed, manual steps |
| `orientation.json → environment_procurement_plan[]` | Machine-readable plan for Alfred each turn |
| `orientation.json → environment_manifest_status` | pending / approved |

Full reference: `playbook-architecture.md` → Environment procurement · `reference.md` → Environment manifest
