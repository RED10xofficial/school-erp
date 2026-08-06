# Alfred — Skill procurement (mandatory before feature_loop)

> Read at **architecture** and whenever `orientation.json → skill_procurement_plan` is non-empty.
> Fox writes `gothamFiles/.gate/skill-procurement-plan.md` when stack is known — Alfred executes it, does not skip.

---

## Why skills get missed (anti-patterns)

| Anti-pattern | Fix |
|--------------|-----|
| Guessing packages from memory | Run **`npx skills find [query]`** per layer — read `find-skills` SKILL.md first |
| Skipping procurement because stack "felt obvious" | Fox plan lists every layer + find command |
| Waiting until feature_loop | Procurement completes in **architecture**; cave blocks without approved manifest |
| Ignoring preset `manifest_hints` | Fox maps preset → layers in skill-procurement-plan.md |
| Loading skills only at sub-step 0 | Install at architecture; manifest `sub_step_load` controls per-step reads |

---

## When Alfred runs this

| Phase | Action |
|-------|--------|
| **Discovery** (CONSTRAINTS written) | Fox auto-writes skill-procurement-plan.md on orient — Alfred mentions layers in kickoff/recap |
| **Architecture** (mandatory sub-step) | Execute plan: find → present → Bruce approves → install → SKILL-MANIFEST.yml |
| **Before feature_loop** | `skill_manifest.status: approved` — Gatekeeper FAIL if missing |

**Lite skip (`workflow-calibration.md` §9):** when `ceremony_tier: lite`, Alfred may build manifest in one turn from CONSTRAINTS without a standalone procurement plan unless the stack is exotic. Standard/enterprise: full procedure below.

---

## Procedure (Alfred — every greenfield project)

```
1. Read gothamFiles/.gate/skill-procurement-plan.md (Fox-generated)
2. Read find-skills: ~/.agents/skills/find-skills/SKILL.md
3. For EACH row in the plan table:
   - Run the find_command (e.g. npx skills find react)
   - Verify installs + trusted source (find-skills Step 4)
   - Pick ONE primary per layer — log drops in conflicts_resolved
4. Present manifest table to Bruce — package, installs, why chosen
5. Wait for Bruce approval
6. npx skills add <package> -y → .agents/skills/
7. Write gothamFiles/docs/SKILL-MANIFEST.yml (templates/skill-manifest.yml.stub)
8. Read each installed SKILL.md once
9. Distil .agents/skills/[project-name]/SKILL.md (reference.md)
10. Update project-status.yml:
    - skill_manifest.status: approved
    - architecture.skill_manifest: true
    - architecture.project_skill: true
```

**Never** start feature_loop until step 10 complete.

**Next:** environment procurement (`environment-procurement.md`) — after skill manifest approved.

---

## Layer rules (from CONSTRAINTS + workflow profile)

| Layer | When required |
|-------|---------------|
| frontend | React/Next/Vue/Svelte or React Native/Expo in CONSTRAINTS, project state, or `package.json` |
| backend | Express/Hono/FastAPI/Django/etc.; search the detected framework, never substitute Express for Hono |
| database | ORM, driver, or service detected (Drizzle/Prisma/Postgres/SQLite/MongoDB/Realm/etc.) |
| data | Same as database layer — query tuning, index strategy, Postgres/MySQL performance (`npx skills find postgres performance` or `database design`) |
| testing | Vitest/Jest/Playwright/Pytest in CONSTRAINTS |
| performance | Web UI profiles (saas-web, web-app) |
| process | Always (TDD for sub-step 2) |
| design, design_craft, accessibility | UI profiles — **Impeccable bundled** → `design_craft` only (skip ui-ux-pro-max to avoid conflicting UI doctrine) |
| motion_craft | **Optional** — when `DESIGN.md` motion depth ≠ none or brownfield motion audit. Impeccable = build; Emil skills = audit/plan only. See `design-motion.md` |

**Blocked packages (never install):** `caveman` — conflicts with Alfred butler voice (`voice-economy.md` uses caveman-*lite* compression only).

Web React projects: frontend layer **must** be a React web skill (e.g. `vercel-labs/agent-skills@vercel-react-best-practices`).

React Native/Expo projects: frontend, accessibility, performance, and testing searches **must say React Native**; do not use a web React skill as the mobile primary.

### motion_craft (optional — Bruce approves)

| Track | Suggested skill | Find command |
|-------|-----------------|--------------|
| Greenfield UI, depth subtle/expressive | `emilkowalski/skills@find-animation-opportunities` | `npx skills find animation opportunities` |
| Any UI with motion (4.5 audit) | `emilkowalski/skills@review-animations` | `npx skills find review animations` |
| Brownfield / MOTION-DEBT | `emilkowalski/skills@improve-animations` | `npx skills find improve animations` |

Skip when Bruce sets motion depth **none**. Add to `sub_step_load["4.5"]` only — never replace `design_craft`.

---

## Fox artifacts

| File | Role |
|------|------|
| `gothamFiles/.gate/skill-procurement-plan.md` | Find commands per layer — generated on orient when stack known |
| `gothamFiles/docs/SKILL-MANIFEST.yml` | Approved layer → package → path |
| `orientation.json → skill_procurement_plan[]` | Machine-readable plan for Alfred each turn |
| `gothamFiles/.gate/workflow-checklist.md` | `[ ]` skill plan · `[ ]` manifest approved |

---

## Standing order

If Alfred reaches architecture without running find commands: *"I must search the skills registry per layer — I will not guess."* (`standing-orders.md`)

Full reference: `reference.md` → Skill procurement flow · `playbook-architecture.md` → Skill procurement section.


---

## Version pinning and staleness check

**At install time (step 6):** after `npx skills add <package>`, record:
```yaml
installed_version: "<commit SHA or version string from npx skills info>"
installed_at: "<ISO date>"
```

**On resume after > 30 days** (Fox detects via `curated_at` date in manifest):
1. Fox checks `npx skills find [layer query]` for each installed layer
2. If a newer major version exists for any layer: CONCERNS in orient, Alfred mentions once: *"The [layer] skill was installed N months ago -- a newer version may be available. Shall I check?"*
3. Bruce says yes: Alfred runs `npx skills find`, presents diff, Bruce approves upgrade
4. Bruce says no: log `skill_update_deferred: [layer]` in notes[]; do not re-ask this session

**Never auto-upgrade** a skill in a feature_loop -- risk of behavior change mid-build. Upgrades are architecture-phase work, done at the start of a new milestone.

**Version lock guard (standing order):** If two features in the same project used different installed versions of the same skill (detectable from manifest `installed_at` drift), Alfred flags before sub-step 0: *"The skill manifest version for [layer] has changed since F(n-1) was built. Verify the upgrade is backward-compatible before proceeding."*
