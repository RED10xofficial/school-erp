---
name: classsync
description: Distilled ClassSync project rules — load every feature sub-step. Layer skills at paths below for depth.
---

# ClassSync — project skill

Teacher–parent communication for one Kerala school. React web admin + React Native mobile. Hono on Cloudflare Workers. D1 + KV + R2. DPDP-strict. Track: oracle.

## Non-negotiables

- **Domain language:** LinkedContact (not Parent-as-entity), StudentLink, PrimaryGuardian, ClassTeacher, SubjectTeacher, TeachingAssignment — see `gothamFiles/docs/CONSTRAINTS.md`
- **DPDP:** children’s data; PrimaryGuardian consent gates processing; freeze LinkedContact access when primary revoked; no child names in AI provider payloads
- **Tenancy:** single-school deploy. `multi_tenant: false`. Never add `tenant_id`, RLS tenancy, or multi-school routing.
- **i18n:** English + Malayalam at launch
- **Stack:** Hono on CF Workers · D1 (Drizzle schemas) · KV · R2 · React web · React Native
- **Ponytail + Tailwind v4 tokens** — no arbitrary values; semantic tokens only
- **Planning before code:** discovery → PRDs → architecture → cave PASS before F1 scaffold

## Layer skills (when in doubt, re-read)

| Layer | Package | Path |
|-------|---------|------|
| frontend | vercel-react-best-practices | `.agents/skills/vercel-react-best-practices` |
| mobile | vercel-react-native-skills | `.agents/skills/vercel-react-native-skills` |
| backend | hono | `.agents/skills/hono` |
| platform | workers-best-practices | `.agents/skills/workers-best-practices` |
| tooling | wrangler | `.agents/skills/wrangler` |
| database | d1-drizzle-schema | `.agents/skills/d1-drizzle-schema` |
| db_migrate | d1-migration | `.agents/skills/d1-migration` |
| design | ui-ux-pro-max | `.agents/skills/ui-ux-pro-max` |
| design_craft | impeccable | `.agents/skills/impeccable` |
| accessibility | wcag-audit-patterns | `.agents/skills/wcag-audit-patterns` |
| performance | core-web-vitals | `.agents/skills/core-web-vitals` |
| process | tdd | `.agents/skills/tdd` |

Full manifest: `gothamFiles/docs/SKILL-MANIFEST.yml` · load only `sub_step_load` layers per sub-step.

## Stack rules (distilled)

- **React web:** eliminate waterfalls; watch bundle size; prefer Vercel React practices
- **React Native:** list performance first; Reanimated for animation; Expo-aware patterns
- **Hono:** route/middleware/validation per Hono skill; use `npx hono request` for unit-style HTTP; Workers bindings → `workers-fetch` / wrangler
- **Workers:** retrieve Cloudflare docs before writing bindings/config; no floating promises; no secrets in source
- **Wrangler:** prefer `wrangler.jsonc`; set recent `compatibility_date`; run `wrangler types` after config changes
- **D1/Drizzle:** FKs always enforced; no native BOOLEAN/DATETIME; 100 bound-param limit; JSON as TEXT
- **Migrations:** use d1-migration patterns — never hand-edit production D1 blindly
- **TDD:** red → green at agreed seams; no implementation-coupled tests
- **A11y:** WCAG 2.2 AA target; POUR; audit before demo
- **Perf (web):** LCP ≤2.5s · INP ≤200ms · CLS ≤0.1 at p75

## Specs

- Features: `gothamFiles/docs/FEATURE_LIST.md` · PRDs: `gothamFiles/docs/features/F*.md`
- NFR / CONSTRAINTS / OUT_OF_SCOPE under `gothamFiles/docs/`
- Status: `project-status.yml`
