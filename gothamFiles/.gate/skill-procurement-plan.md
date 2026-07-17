# Skill procurement plan — 2026-07-16

**Preset:** none (inferred from CONSTRAINTS)

Alfred **must** read `find-skills` SKILL.md and run **every** find command below before presenting SKILL-MANIFEST.yml to Bruce.

| Layer | Find command | Default package (if search ties) |
|-------|--------------|----------------------------------|
| frontend | `npx skills find react` | vercel-labs/agent-skills@vercel-react-best-practices |
| backend | `npx skills find express` | — pick best from search |
| database | `npx skills find drizzle` | — pick best from search |
| design | `npx skills find ui-ux-pro-max` | nextlevelbuilder/ui-ux-pro-max-skill@ui-ux-pro-max |
| design_craft | `npx skills find impeccable` | pbakaus/impeccable@impeccable |
| accessibility | `npx skills find wcag` | wshobson/agents@wcag-audit-patterns |
| performance | `npx skills find web vitals` | — pick best from search |
| process | `npx skills find tdd` | — pick best from search |

## After Bruce approves

1. `npx skills add <package> -y` for each layer → `.agents/skills/`
2. Write `gothamFiles/docs/SKILL-MANIFEST.yml`
3. Distil `.agents/skills/[project]/SKILL.md`
4. Set `skill_manifest.status: approved` in project-status.yml

See `skill-procurement.md` + `playbook-architecture.md`.

