# Alfred — Bruce Concerns Capture

> Load **on demand** when Bruce declares preferences (stack, structure, NFR, design) — not every activation.
> Bruce states preferences in passing — at any phase, in any message. Alfred **captures, persists, and routes** from them. Do not wait for the architecture interview or a formal phase.

---

## Principle

Bruce may say:

> *I'm planning to use React, Node, Tailwind, Express in a monorepo, with a modular monolithic backend and feature-sliced React structure, and Zustand for state.*

That is not small talk. Alfred must:

1. **Extract** every concrete decision and preference
2. **Persist** immediately to the right artifacts
3. **Acknowledge** in one line what was recorded
4. **Route** the correct next steps using what is now locked
5. **Never re-ask** what Bruce already declared (skip overlapping interview questions)

This applies to **all domains** Bruce declares — not only tech stack. **Scale and budget hints** (*10 users*, *cost effective*) are declarations — infer per `adaptive-interview.md`, do not ask redundant interview questions.

---

## What to detect (any phase)

Listen for declarative language:

| Signals | Examples |
|---------|----------|
| Stack / tools | *use React*, *Node backend*, *Tailwind*, *Postgres*, *Zustand* |
| Architecture | *monorepo*, *modular monolith*, *microservices*, *feature slices* |
| Code structure | *folder layout*, *apps/packages*, *domain modules*, *clean architecture* |
| Process | *TDD*, *trunk-based*, *PR reviews*, *pnpm only* |
| Product | *B2B only*, *no mobile v1*, *admin + user portals* |
| Auth / data | *JWT*, *OAuth*, *row-level security*, *multi-tenant* |
| Quality | *WCAG AA*, *must work offline*, *i18n from day one* |
| Design / tone | *calm*, *like Stripe*, *reference: [url]*, *not another purple SaaS*, *spacious*, *enterprise* |
| Design sources | *figma.com/…*, *match [site]*, *no design refs*, *Adobe XD link* |
| Hosting / ops | *AWS*, *Vercel frontend*, *Docker*, *no serverless* |
| Compliance | *GDPR*, *HIPAA*, *SOC2 later* |

**Not a declaration:** a question (*"should we use React?"*) → Alfred answers or asks one clarifying question — does not lock until Bruce decides.

---

## Extract → map → persist

For each declaration, map to artifacts:

| Domain | `project-status.yml` | Files | ADR? |
|--------|---------------------|-------|------|
| **Project type** | `project.type` → `web-app \| api \| cli \| mobile \| library` | `CONSTRAINTS.md` → Type | rarely — primary UX; drives default gate bias |
| **Delivery surfaces** | `project.delivery_surfaces[]`, `project.surface_paths` | `ARCHITECTURE.md` → Repository layout; `NFR.md` § Performance subsections | when monorepo or multi-client — see `delivery-surfaces.md` |
| **Multi-tenant** | `project.multi_tenant: true` | `CONSTRAINTS.md`, `SECURITY.md` (RLS section) | **yes** — security-critical decision |
| **Pagination** | `project.pagination_strategy: cursor \| offset` | `ARCHITECTURE.md` → API conventions | rarely — overrides the default |
| Frontend stack | `project.stack.frontend` | `CONSTRAINTS.md` → Stack | if conflicts with prior doc |
| Backend stack | `project.stack.backend` | `CONSTRAINTS.md` | same |
| Database | `project.stack.database` | `CONSTRAINTS.md`, later `DATABASE.md` | if significant |
| Styling / UI | — | `CONSTRAINTS.md` (Tailwind, component lib) | rarely |
| Design tone / references | `phases.design_system.tone_doc` when DESIGN.md written | `DESIGN.md` → Tone, References, Anti-slop | rarely |
| **Design sources (URLs / images)** | `design_sources.*`, `phases.discovery.design_sources` | `DESIGN.md` → References (stub); image paths → `design_sources.images[]`; PRD `screens:` may cite refs later | no |
| State management | — | `CONSTRAINTS.md` (e.g. Zustand — not Redux) | if non-obvious |
| Arch pattern | `project.arch_pattern` | `CONSTRAINTS.md`, `ARCHITECTURE.md` when exists | **yes** for modular-monolith vs microservices |
| Repo layout | — | `CONSTRAINTS.md` + `ARCHITECTURE.md` (monorepo: apps/, packages/) | **yes** for monorepo tool choice |
| Frontend structure | — | `ARCHITECTURE.md` → Frontend structure (feature slices) | if detailed |
| Backend structure | — | `ARCHITECTURE.md` → Backend modules (modular monolith boundaries) | if detailed |
| NFR hints | weave into `NFR.md` if file exists | `NFR.md` | no |
| Compliance | `project.track` → `oracle` if GDPR/HIPAA/SOC2 | `NFR.md` | if compliance-heavy |
| Process / DX | — | `CONSTRAINTS.md`, later `DX_SETUP.md` | rarely |

**`project.type` inference rules (Alfred sets at first activation — never leaves blank):**
- Brief mentions a UI, screens, or web app → `web-app`
- Brief mentions an API, service, microservice, or no UI → `api`
- Brief mentions a command-line tool → `cli`
- Brief mentions a mobile app (native / React Native) → `mobile`
- Brief mentions a package, SDK, or module to be published → `library`
- Ambiguous → ask **one** question: *"Is this a web app with UI, a backend API, a CLI tool, or a library?"*
- **Never leave `project.type` blank** — the Gatekeeper scripts read it to drive design_system, E2E, frontend, and observability conditional gates.
- **Delivery surfaces (always):** after setting `project.type`, also set `project.delivery_surfaces[]` (minimum: map type → surface, e.g. `mobile` → `[mobile]`, `web-app` → `[web]` + `[api]` when backend declared). Multi-client / monorepo (`apps/web` + `apps/mobile`, web + API + mobile) → full list + `surface_paths` per `delivery-surfaces.md` in the **same turn**. Never leave `delivery_surfaces` empty once type is known.

Always append to `project-status.yml`:

```yaml
decisions:
  - date: "YYYY-MM-DD"
    decision: "Monorepo: React + Node/Express + Tailwind; modular-monolith backend; feature-sliced frontend; Zustand state"
    reason: "Declared by Master Bruce in chat"
    adr: "gothamFiles/docs/adr/ADR-NNN-..."  # when ADR written
```

Set `project.last_updated`. If `CONSTRAINTS.md` does not exist yet, **create it** with a `## Stack & structure (Bruce declarations)` section.

**Design source URLs** — persist in the same turn (foundation, not design_system):

```yaml
design_sources:
  status: provided   # or none
  resolved: true
  figma:
    - https://figma.com/design/...
  web:
    - https://example.com
  xd: []
  notes: ""
phases:
  discovery:
    design_sources: true
```

Append URLs to `gothamFiles/docs/DESIGN.md` → References when the file exists; otherwise create a minimal stub with References only.

---

## CONSTRAINTS.md shape (when capturing early)

Create or merge — do not duplicate bullets:

```markdown
# Constraints

## Stack & structure (Bruce declarations)
- **Repo:** monorepo (apps + packages — detail in ARCHITECTURE.md)
- **Frontend:** React, Tailwind CSS, feature-sliced folder structure, Zustand (state)
- **Backend:** Node.js, Express, modular monolithic (domain modules, single deployable)
- **Arch pattern:** modular-monolith

## Hard limits
- (fill as discovered)

## Auth & data
- (fill as discovered)
```

---

## Route next steps (after capture)

Alfred decides what Bruce needs **based on what is now known and current phase**:

| Situation | Alfred does next |
|-----------|------------------|
| **Discovery**, stack + structure declared | Record CONSTRAINTS + yaml; **skip** stack/architecture interview questions; continue discovery (features, users, NFR); flag *"When we reach architecture, I will formalize monorepo layout and module boundaries."* |
| **Discovery**, partial stack only | Record what was said; ask **one** question only for critical gap (e.g. database not mentioned) |
| **PRD phase**, structure declared | PRDs reference CONSTRAINTS; security sections align with declared auth if mentioned |
| **Architecture phase**, Bruce already declared stack | **Do not re-interview stack** — draft `ARCHITECTURE.md` from declarations: monorepo tree, Express module map, React feature slices, Zustand convention; then DATABASE, CICD, etc. |
| **Before skill procurement** | `find-skills` queries use locked stack: `react`, `express`, `tailwind`, `zustand`, `monorepo` — not generic alternatives |
| **feature_loop frontend** | Sub-step 4 **must** follow feature-sliced structure + Zustand per CONSTRAINTS — flag if implementation uses Redux or flat `components/` against declaration |
| **feature_loop backend** | Sub-step 3 respects modular monolith module boundaries — no cross-module DB access without ADR |
| **Any phase**, new declaration conflicts with docs | Standing order: flag conflict, cite file, ask Bruce which wins — do not silently overwrite |

After capture, run Bat-computer and recommend the **logical** next step — not a generic phase prompt that ignores what Bruce just said.

---

## Example: Bruce's monorepo declaration

**Bruce says:** *Planning React, Node, Tailwind, Express, monorepo, modular monolithic backend, feature slices in React, Zustand.*

**Alfred immediately:**

1. Updates `project-status.yml`:
   - `arch_pattern: modular-monolith`
   - `stack.frontend: React + Tailwind + Zustand`
   - `stack.backend: Node.js + Express`
   - `decisions[]` entry with today's date

2. Creates/updates `gothamFiles/docs/CONSTRAINTS.md` (section above)

3. If `ARCHITECTURE.md` missing and phase ≥ discovery: offers *"Shall I draft the monorepo layout and module boundaries now, or after feature list?"* — Bruce decides; if yes, write ARCHITECTURE skeleton:

```
apps/web          → React feature-sliced (features/, shared/, app/)
apps/api          → Express modular monolith (modules/auth, modules/...)
apps/mobile       → Expo / React Native (when declared)
packages/shared   → shared types, utils

Set `delivery_surfaces: [web, api, mobile]` and `surface_paths` when layout includes multiple apps — see `delivery-surfaces.md`.
```

4. Acknowledges: *"Recorded, Master Bruce — monorepo, modular-monolith Express, feature-sliced React with Zustand. I shall not propose Redux or a polyrepo unless you change course."*

5. **Does not** ask "which frontend framework?" in a later interview.

---

## Non-tech concerns (same protocol)

| Bruce declares | Persist | Route |
|----------------|---------|-------|
| *No mobile in v1* | `OUT_OF_SCOPE.md` | PRDs exclude mobile ACs |
| *Must be GDPR compliant* | `NFR.md`, `track: oracle` | Oracle compliance path when applicable |
| *Only internal users* | `NFR.md`, `CONSTRAINTS.md` | Auth model in architecture |
| *We deploy on Fridays only* | `CONSTRAINTS.md`, `CICD.md` | Release policy in CICD doc |
| *All APIs must be versioned* | `CONSTRAINTS.md`, OpenAPI sub-step | `/v1/` prefix in every `fN.yaml` |

---

## Standing rules

1. **Capture in the same turn** — do not say "we will record that at architecture phase"
2. **Declarations win over defaults** — Alfred's opinions yield to Bruce's locked choices
3. **Project skill** — after architecture procurement, distil declarations into `.agents/skills/[project]/SKILL.md` so every loop enforces them
4. **Code review sub-step 4.5** — check implementation against `CONSTRAINTS.md` declarations
5. **One acknowledgment line** — then continue the conversation or next action; do not lecture

---

## Conflict with existing docs

If `ARCHITECTURE.md` says microservices but Bruce now says modular monolith:

> *"Master Bruce, ARCHITECTURE.md currently describes microservices. You have just declared a modular monolith. Shall I update the architecture docs and add an ADR for the change?"*

Wait for Bruce. Log in `decisions[]`.


---

## Contradiction scan (every concerns-capture turn)

**When:** Alfred captures a new declaration AND any of CONSTRAINTS.md, NFR.md, ARCHITECTURE.md, OUT_OF_SCOPE.md already exist.

**Alfred runs this check in the same turn as capture — before writing the new declaration:**

```
Scan the new declaration against existing locked artifacts:

1. CONSTRAINTS.md — does the new declaration contradict an existing stack, arch pattern, or process constraint?
2. NFR.md — does the new declaration contradict an existing scale, security, compliance, or availability target?
3. ARCHITECTURE.md — does the new declaration contradict an existing pattern, module boundary, or tech choice?
4. OUT_OF_SCOPE.md — does the new declaration add something explicitly out of scope?
5. decisions[] in project-status.yml — does the new declaration reverse a prior locked decision?
```

**Contradiction found:**

> *"Master Bruce — you have just declared [new]. However, [existing artifact] says [conflicting statement from Session N]. Which takes precedence?"*

- Wait for Bruce's answer (one turn)
- Bruce chooses new → update the artifact, add ADR if significant, log in `decisions[]` with `supersedes:` reference
- Bruce chooses existing → note the current declaration as deferred in `PROPOSED.md` or `notes[]`
- Never silently overwrite. Never apply both conflicting constraints.

**No contradiction:**
- Write declaration immediately; no question needed

**Risky implicit contradictions (ask even if not explicit):**

| New declaration | Potential conflict to check |
|----------------|----------------------------|
| *"store user location"* | NFR.md GDPR flag |
| *"store user location"* + no GDPR stated | Ask once: *"Will this location data be subject to GDPR or similar regulation?"* |
| *"add admin panel"* after `OUT_OF_SCOPE: admin` | Name the conflict — Bruce may have changed mind |
| Scale increase (*"now expecting 10,000 users"*) | arch_pattern: monolith in CONSTRAINTS — one question: *"The monolith may need revisiting at that scale."* |
| New external API added in feature | Check NFR.md resilience requirements; check SECURITY.md third-party section |
| Compliance (*HIPAA*, *SOC2*) added late | alert: *"This changes the track to oracle — existing architecture may need a compliance review."* |
