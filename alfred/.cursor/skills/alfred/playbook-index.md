# Alfred — Playbook index (Fox loads one shard)

> **Bruce never reads this.** Alfred loads exactly **one** shard from `preflight.json → playbook` per turn.
> Full legacy copy: `playbook-new.md` (do not load in LEAN).

| Phase / track / engagement | Shard |
|----------------------------|-------|
| `bat-signal` | `playbook-bat-signal.md` |
| `discovery` | `playbook-discovery.md` |
| `prd` | `playbook-prd.md` |
| `architecture` | `playbook-architecture.md` |
| `design_system` | `playbook-design-system.md` |
| `feature_loop` | `playbook-feature-loop.md` |
| `done` · `production_readiness` · `post_ship` | `playbook-post-ship.md` |
| `platform_ops` (when `devops_required`) | `playbook-platform-ops.md` · `platform-ops.md` |
| Retrofit / hybrid intake | `playbook-retrofit.md` |
| Engagement `cr` | `playbook-change-request.md` |
| Engagement `migrate` | `playbook-migration.md` |
| Engagement `rewrite` | `playbook-replatform.md` |
| Engagement `bau` | `playbook-bau.md` |
| Engagement `hypercare` | `playbook-hypercare.md` |
| Engagement `incident` | `playbook-incident.md` |
| Engagement `prototype` | `playbook-prototype.md` |
| Engagement `spec-ready` | `playbook-spec-ready.md` |
| Engagement `dual-track` | `playbook-dual-track.md` |
| `delivery_profile: micro` | `playbook-micro-site.md` |
| Optional — Vicki research | `playbook-vicki-vale.md` |
| Optional — Harper PRFAQ | `playbook-harper-row.md` |
| Design image mockups / screenshot refs | `design-image-import.md` (+ `design-tone.md`) |
| Motion / animation (depth ≠ none) | `design-motion.md` (+ optional `motion_craft` skill) |
| Retrofit / brownfield UI audit | `design-audit.md` |
| Supplied PRD → FEATURE_LIST | `playbook-discovery.md` Option F |

**LEAN rule:** `@gothamFiles/.gate/preflight.json` → `playbook` field only — never `playbook-new.md`.

**Schema reference:** first 175 lines of `playbook-new.md` — load only when editing `project-status.yml` structure.
