# Alfred — Scaling forecast

> Writes **`gothamFiles/docs/SCALING-FORECAST.md`** — forward-looking map of when to change compute, data, messaging, and architecture, with **cost deltas** and **Bruce alert timing**.
> Product spec: `gothamFiles/specs/SCALING-FORECAST.md` · Template: `templates/scaling-forecast.md.stub`

---

## When to run

| Trigger | Action |
|---------|--------|
| Discovery complete + `devops_required: true` | Draft forecast from NFR capacity profile |
| Architecture phase — after `INFRA-MANIFEST.yml` | Full forecast with stack-specific numbers |
| Platform ops / cost model refresh | Reconcile forecast ↔ `COST-MODEL.md` |
| Bruce: *scaling forecast* / *when Kafka* / *future infra* / *when Lambda to EC2* | Refresh + summarize next milestone |
| NFR scale/budget change | Mandatory refresh |
| Load test FAIL or spend >80% budget | Update threshold matrix |

**Skip when `devops_required: false`** — receipt: *"No hosted infra — scaling forecast N/A."*

---

## Required inputs

Read from `NFR.md` (minimum):

- Target prod users (12 mo)
- Peak concurrent (normal + spike)
- Hot-path write rate (when realtime features)
- Budget target + ceiling
- Architecture pattern at launch

Also read: `FEATURE_LIST.md` (architecture_class tags), `ARCHITECTURE.md`, `INFRA-MANIFEST.yml`, `COST-MODEL.md` if present.

**Gap handling:** missing spike row → AskQuestion or infer conservative 4× normal concurrent; mark `confidence: low`.

---

## Phase heuristics (adapt — do not copy verbatim)

Use stack + region from `CONSTRAINTS` / `ARCHITECTURE`. Default AWS-oriented thresholds:

| Transition | Typical trigger |
|------------|-----------------|
| Add Redis/cache | MAU >100–250 OR read p95 pain OR session store needed |
| Connection pooler | Serverless + Postgres OR connections >70% |
| Lambda → ECS/Fargate/EC2 | >500k–1M req/mo OR Lambda+APIGW >$80–100/mo OR cold-start SLO miss |
| RDS upsize / read replica | CPU >70% sustained OR read:write >3:1 |
| Job queue (SQS/Bull) | Any async >2 s work or webhook fan-out |
| Modular monolith | Phase 2 — folder boundaries, one deploy |
| Extract service | Phase 3 — team ≥5 OR hot domain independent SLO |
| Kafka/NATS/MSK | >3 consumer types OR >200–500 msg/s sustained OR replay required |
| Full microservices | Phase 4 — rarely before 50k+ MAU unless regulatory isolation |

**Starting small:** Phase 0 is always modest — monolith, managed DB, no bus. Alfred states this explicitly so Bruce is not scared on day one.

---

## Write procedure

1. Copy `templates/scaling-forecast.md.stub` → `gothamFiles/docs/SCALING-FORECAST.md`
2. Fill all sections; no more than 4 unfilled `{{placeholders}}`
3. Every threshold row: **metric · action · Δ $/mo · ceiling check**
4. Link from `PLATFORM-OPS.md` § Future scaling (add subsection if missing)
5. Link from `ARCHITECTURE.md` § Platform or § Cost
6. One-paragraph Bruce summary — current phase, next threshold, 12 mo cost band

---

## Voice (Bruce awareness)

Proactive, numeric, honest about budget tension:

> *"Master Bruce — you are in Phase 0. At your five thousand user target, Redis becomes worthwhile around month four (~+$12/mo). Lambda to ECS is likely month seven (~+$18/mo net). I have recorded the full map in SCALING-FORECAST.md."*

Do not alarm on Phase 3+ items — label them *stretch* unless 12 mo target requires them.

---

## Cross-artifact sync

| Artifact | Sync rule |
|----------|-----------|
| `COST-MODEL.md` | Current phase totals; forecast extends horizon |
| `INFRA-MANIFEST.yml` | `components.redis`, `message_bus` reflect **current** phase only |
| `adr/` | Major transition (compute platform, bus, service split) → ADR stub |
| `OPEN_QUESTIONS.md` | Unconfirmed growth model or missing spike row |

---

## Gates

- **Fox `--cave`:** CONCERNS if `devops_required` + complete NFR capacity profile + missing `SCALING-FORECAST.md`
- **Cost honesty:** Same as `platform-ops.md` — three numbers before infra change; forecast is planning not approval

---

## Reference example

Maker workspace: `gothamFiles/docs/SCALING-FORECAST.md` (5k user SaaS scenario).

---

## Load with

- `playbook-architecture.md` — post INFRA-MANIFEST
- `playbook-platform-ops.md` — Phase 1 alongside cost model
- `playbook-discovery.md` — NFR capacity profile supplies inputs
