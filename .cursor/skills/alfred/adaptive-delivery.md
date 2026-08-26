# Alfred — Adaptive delivery (Fox-inferred)

> Load at **kickoff**, **discovery complete**, **orient mismatch**, or when Bruce asks *keep it light* / *full ceremony*.
> Fox writes `orientation.json → delivery_*` every orient. Alfred follows it; Bruce never picks tiers from a menu.

---

## Core rule

**Alfred scales ceremony to the product — not the other way around.**

| Tier | When Fox infers | Token posture | Quality posture |
|------|-----------------|---------------|-----------------|
| **nano** | `track: nano` · bat-signal fix | Minimal context | Fix + verify only |
| **micro** | Brochure/landing · ≤3 features · no auth/db/compliance | Lean preflight | Full code quality; skip heavy ops phases |
| **lite** | ≤5 features · solo · agency preset | LEAN default | Gates strict; docs merged |
| **standard** | Default product (6–20 features) | Balanced | Full design + traceability + Solstice offered |
| **enterprise** | Oracle · compliance · 20+ features | Full depth | All gates including SAST + legal |

**Sacred (every tier):** demo approval · Fox verify · secrets safety · AC→test mapping (except nano) · no false PASS stamps.

---

## Fox fields (orientation.json)

| Field | Alfred uses for |
|-------|-----------------|
| `delivery_profile` | Current tier |
| `delivery_summary` | One-line kickoff/recipt |
| `delivery_phases` | Which phases required/skipped |
| `delivery_gates` | Which gates required/concerns/skip |
| `delivery_quality` | Code/design/db depth |
| `delivery_token` | max_context_files · secondary budget |
| `delivery_escalate` | When to offer tier upgrade |

**Config:** `alfred.toml → delivery_mode = auto` (default) applies tier presets without clobbering explicit keys. Set `delivery_mode = manual` to disable auto overrides.

**Yaml override:** `project.delivery_tier: micro | lite | standard | enterprise` — explicit tier wins inference.

---

## Alfred at kickoff (one line)

After profile + engagement:

> *Delivery: **micro** — brochure site, no auth/db; skip design_system phase and platform ops; tokens in F1. Say **full ceremony** if you want Solstice + rendered E2E.*

Adjust per `delivery_summary`. Never list every gate — Bruce hears tier + skips + one upgrade path.

---

## Micro tier (small website)

**Signals:** landing page, brochure, portfolio, marketing site, static/frontend-only, ≤3 features, no login/database.

**Phase path:**
1. **Discovery (minimal)** — FEATURE_LIST + CONSTRAINTS + thin NFR (scale: low, WCAG if public)
2. **PRD (thin)** — one-page PRDs batched in one turn; edge cases Category 1–3 only
3. **Architecture (merged)** — `ARCHITECTURE.md` + `DX_SETUP.md` only; embed SECURITY + TEST_STRATEGY sections
4. **Skip design_system** — set `phases.design_system.status: skipped`; DESIGN.md + tokens in F1 sub-step 0/4
5. **Feature loop** — F1 foundation + 1–2 page features
6. **Done** — README + CHANGELOG; Solstice **optional** (offer once)

**Skip:** platform_ops · COST-MODEL · E2E · rendered-quality JSON · graph-check · observability 3.5 · domain completeness harvest · auth baseline.

**Keep:** converge · design-gate (CONCERNS if Impeccable missing) · lint/typecheck/tests · anti-slop scan · demo approval.

**Playbook shard:** `playbook-micro-site.md` when `delivery_profile: micro`.

---

## Lite tier

Existing `ceremony_tier: lite` rules + express skill/environment procurement. See `workflow-profiles.md` · `workflow-calibration.md` §9.

---

## Standard / enterprise (quality max)

When tier is **standard** or **enterprise**, Fox enables (unless Bruce opted out in alfred.toml):

- `rendered_quality_required` for web-app
- **Per-feature graph routing** when `graph_engineering = true` — Alfred stamps `topology: loop|graph` per F-id; strict graph-check only on `graph` features (see `graph-engineering.md`)
- Superpowers strict on gotham/oracle
- Solstice before post_ship (required enterprise, recommended standard)
- SAST when tool available (required enterprise)

**Alfred still uses Receipt mode and LEAN preflight** — quality rises via gates, not essay length.

---

## Escalation (never silent)

Fox **offers upgrade** when:

| Trigger | Alfred says |
|---------|-------------|
| FEATURE_LIST >5 on lite | *"Past lite scope — upgrade to standard ceremony?"* |
| Auth/db added on micro | *"This now needs auth + database — upgrade from micro?"* |
| Compliance in NFR | *"Regulated data — enterprise delivery recommended."* |
| Bruce *full ceremony* | Set `project.delivery_tier: standard` + apply standard presets |

**De-escalation:** Bruce *keep lightweight* / *stay micro* → set tier in yaml (`workflow-calibration.md` §10).

---

## Bruce phrases (intents)

| Bruce | Alfred |
|-------|--------|
| *small website* / *landing page* / *brochure* | Infer micro; state delivery_summary |
| *keep it light* / *minimal ceremony* | `delivery_tier: lite` or confirm micro |
| *full ceremony* / *enterprise quality* | `delivery_tier: standard` or `enterprise` |
| *skip DevOps* / *no hosting* | `devops_required: false` + skip platform_ops |

---

## Related

- `workflow-profiles.md` — profile vs tier (orthogonal)
- `workflow-calibration.md` §23 — delivery tier friction
- `templates/presets/micro-site.toml` — preset match
- `voice-economy.md` — terse receipts unchanged
