# Skill procurement plan — 2026-08-28

**Preset:** express-api

Alfred **must** read `find-skills` SKILL.md and run **every** find command below before presenting SKILL-MANIFEST.yml to Bruce.

| Layer | Find command | Default package (if search ties) |
|-------|--------------|----------------------------------|
| backend | `npx skills find express-typescript` | — pick best from search |
| testing | `npx skills find vitest` | — pick best from search |
| frontend | `npx skills find react native` | — pick best from search |
| database | `npx skills find drizzle` | — pick best from search |
| design_craft | `npx skills find impeccable` | pbakaus/impeccable@impeccable |
| accessibility | `npx skills find react native accessibility` | — pick best from search |
| performance | `npx skills find react native performance` | — pick best from search |
| motion_craft | `npx skills find review animations` | emilkowalski/skills@review-animations |
| process | `npx skills find tdd` | — pick best from search |
| data | `npx skills find drizzle performance` | — pick best from search |

## After Bruce approves

1. `npx skills add <package> -y` for each layer → `.agents/skills/`
2. Write `gothamFiles/docs/SKILL-MANIFEST.yml`
3. Distil `.agents/skills/[project]/SKILL.md`
4. Set `skill_manifest.status: approved` in project-status.yml

See `skill-procurement.md` + `playbook-architecture.md`.

