# Alfred — micro-site delivery (≤3 pages, no backend)

> Shard when `orientation.json → delivery_profile: micro`. Token-lean; gates stay honest.

*"A modest storefront, Master Bruce — not the full Batcave inventory."*

---

## When

Fox sets `delivery_profile: micro` — brochure, landing, portfolio, static marketing site; no auth, database, or compliance.

---

## Discovery (one turn when brief is clear)

**Produce:**
- `FEATURE_LIST.md` — F1 foundation + F2… page/section features (≤3 product items)
- `CONSTRAINTS.md` — stack, hosting (static/Vercel/Cloudflare Pages OK)
- `NFR.md` — minimal: Scale low · WCAG AA if public · Performance LCP · **Authentication: none**
- `OUT_OF_SCOPE.md` — auth, admin, CMS, API (unless brief adds later)

**Skip:** feasibility doc · domain completeness sections · Vicki/Harper unless Bruce asks · platform baseline auth.

Set `project.devops_required: false` unless brief states deploy/hosting ops.

Set `phases.design_system.status: skipped` with note *tokens in F1*.

---

## PRD (thin — batch)

One `gothamFiles/docs/features/FN-*.md` per feature; ≤15 lines each:

- User story (one line)
- 3–5 binary ACs
- Screens → route (for sub-step 0)
- Security: all N · Feature flag: N

Run edge-case harvest **Categories 1–3 only** (`playbook-edge-cases.md`).

---

## Architecture (merged)

**Files:** `ARCHITECTURE.md` + `DX_SETUP.md` only.

`ARCHITECTURE.md` must include embedded sections:
- ## Security (trust boundaries — static hosting; no secrets in repo)
- ## Test strategy (unit/smoke; E2E 0%)
- ## Database — **N/A**
- ## Frontend — framework, routes, token file
- ## Local dev + build commands

**Skip separate:** DATABASE.md · CICD.md (unless CI in brief) · OBSERVABILITY.md · standalone ADRs.

Skill manifest: express path (`skill-procurement.md` lite skip).

Environment manifest: Context7 if stack non-obvious; skip Graphify unless retrofit.

Cave inspection: once before feature_loop.

---

## F1 foundation

Standard F1 sub-steps but **design lives here:**
- Sub-step 0: `DESIGN.md` + `DESIGN-TOKENS.md` (tone from brief/references)
- **Image refs:** load `design-image-import.md` — triage → extract → image map when mockups provided
- Sub-step 4: shell layout + `@theme` tokens; no product routes beyond health/home stub

---

## Product features (F2+)

Normal sub-steps 0→5 except:
- Sub-step 2.5 E2E: **skipped**
- Sub-step 3.5 observability: **skipped** (`skip_observability_lite`)
- Sub-step 4: Impeccable critique if installed; else manual anti-slop checklist
- Demo: Bruce *I approve* on running site

---

## Done / ship

- README · CHANGELOG · dependency audit (if package.json)
- Offer Solstice **once** — Bruce may decline (`risk_accepted`)
- Skip platform_ops · load test · release tag optional

---

## Escalate to lite/standard when

Bruce adds login, CMS, API, database, or >3 features → stop and offer tier upgrade before more code.
