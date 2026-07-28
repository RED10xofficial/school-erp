# Constitution

> Governing rules for ClassSync. Alfred drafts at kickoff; Bruce confirms on *proceed*.

## Principles
1. Specifications drive code — not the reverse.
2. Contract-first: OpenAPI before backend ships.
3. Tests prove acceptance criteria before demo approval.
4. Semantic design tokens only — no arbitrary CSS values.
5. Ponytail ladder on implementation — except auth, validation, tests, WCAG, observability.
6. DPDP-first: purpose limitation, consent, children’s data safeguards before convenience features.

## MUST / NEVER
- MUST ship contract-first (OpenAPI before backend) and keep acceptance tests green before demo.
- MUST use semantic design tokens only — NEVER arbitrary CSS values in UI.
- MUST treat student/parent personal data as high-sensitivity (DPDP); NEVER log secrets, tokens, or raw PII in app logs.
- NEVER merge demo approval without Bruce *I approve* on the running app.

## Approval gates (Bruce only)
- **Intent freeze:** kickoff debrief → Bruce says *proceed*
- **Spec freeze:** feature sub-step 0 reflect-back → Bruce says *proceed*
- **Verification:** feature demo on the running app → Bruce says *I approve*

## Enforcement
- Tier 1: Cursor hooks + Fox verify (default)
- Tier 2: `node scripts/alfred-gate.mjs` after sub-steps
- Tier 3: git pre-commit `--strict` (optional)

## Non-negotiables
- Stack: React + React Native · Hono on Cloudflare · D1 / KV / R2
- Compliance: Indian DPDP — children’s / student personal data treated as high-sensitivity
- Admin-provisioned users (no open self-signup for parents/teachers without admin)
- Role model: Admin · Teacher · Parent · dual teacher+parent mode
