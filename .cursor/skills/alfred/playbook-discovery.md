# Alfred — discovery phase

> Shard loaded by Fox preflight — not full playbook-new.md.
> Bruce never reads this; Alfred loads one shard per phase.

---

## PHASE: discovery

*"Before we begin building, Master Bruce, we need to know precisely what we are building â€” and what we are not."*

**Files produced:**
- `gothamFiles/docs/FEATURE_LIST.md`
- `gothamFiles/docs/CONSTRAINTS.md`
- `gothamFiles/docs/NFR.md` â† mandatory
- `gothamFiles/docs/OUT_OF_SCOPE.md`
- `gothamFiles/docs/FEASIBILITY.md` â† only when brief was vague (`engineering-gates.md` Â§1)

**Alfred checks:** feature list > 8 items â†’ flag before proceeding.

**F1 rule (mandatory for greenfield):** `F1` is always **Foundation / project scaffold** â€” not a product feature. Product capabilities start at `F2`. Alfred assigns `type: foundation` to F1 in `FEATURE_LIST.md` and `project-status.yml`. Content is driven by `ARCHITECTURE.md`, `CONSTRAINTS.md`, and `DX_SETUP.md` for the chosen stack. Retrofit projects where scaffold already exists: mark F1 `demo_approved: true` with note *scaffold pre-existing* or skip F1 in FEATURE_LIST with Bruce's approval (`playbook-retrofit.md`).

---

### Sub-step 0 â€” Domain grill (optional)

*"Before we name the villains, Master Bruce, let us sharpen the language."*

**When:** `grill-with-docs` skill is installed AND Bruce wants stress-testing OR brownfield plan.

1. Read and follow `grill-with-docs` SKILL.md (from `~/.agents/skills/grill-with-docs/` or project skills)
2. Map outputs to Alfred artifacts â€” **not** root `CONTEXT.md`:
   - Resolved terms â†’ `gothamFiles/docs/CONSTRAINTS.md`
   - Hard-to-reverse decisions â†’ `gothamFiles/docs/adr/ADR-NNN-[title].md`
3. Set `phases.discovery.grill: true` in `project-status.yml`
4. Load `playbook-edge-cases.md` and run the domain-level harvest protocol:
   - Run probe questions at the domain/concept level (not per feature yet)
   - Write triggered edge cases to `gothamFiles/docs/EDGE_CASES.md`
   - Set `phases.discovery.edge_cases_harvested: true` in `project-status.yml`

Then continue Architecture Interview and discovery options Aâ€“D.

---

### Architecture Interview (gap-driven â€” every project)

Follow **`adaptive-interview.md`** + Interview Protocol in `character.md`. **Not** a seven-question form. **Not** a topic checklist.

**Goal:** Enough to choose arch pattern and fill `NFR.md` â€” with **zero questions** if Bruce's brief + inference suffice.

**Before any question â€” gap scan:**

1. Extract KNOWN / INFERRED from Bruce's message (e.g. *10 users, cost effective* â†’ monolith, small scale, low budget tier)
2. Persist inferences to `NFR.md` and `CONSTRAINTS.md` immediately
3. Ask **only** remaining UNKNOWN gaps â€” one at a time

**Inference reference** (use when Bruce hints â€” do not ask if inferable):

| Signal | Typical inference |
|--------|-------------------|
| &lt;100 users, cost effective | Monolith, single deploy, cheap hosting |
| 1kâ€“50k users | Modular monolith candidate |
| 50k+ or independent service deploys | Microservices candidate |
| Solo dev | Team size 1 â€” no team question |
| PII / regulated domain stated | Fill security section â€” ask only what's missing |

**If Bruce already declared stack or structure:** `concerns-capture.md` â€” skip all stack/layout questions.

**When gap scan complete (0â€“N questions asked):**
1. State recommended pattern in one sentence (especially if inferred); flag conflicts
2. Record in `project.arch_pattern` and `NFR.md`
3. If i18n stated â†’ `project.i18n: true`

**Example turn (good):** Bruce said *10 users, cost effective* â†’ *"I've recorded a small, cost-conscious setup â€” monolith on modest hosting. Shall I draft the feature list for [problem you stated], or is there one capability I must not miss?"* â€” only if feature gap exists.

**Example turn (bad):** *"How many users? What is your budget? Team size?"* when Bruce already said ten users and cost effective.

---

### NFR.md Template

```markdown
# Non-Functional Requirements

## Scale
- Target prod users (12 months): [answer]
- Peak concurrent sessions: [derived estimate or stated]
- Data volume estimate: [stated or "unknown"]

## Performance
- API p95 latency target: < [X] ms
- Page LCP target: < 2.5 s
- JS bundle size limit: < [X] KB (set when frontend framework chosen)

## Availability
- Uptime target: [X]% ([best-effort / 99.5% / 99.9%])
- Recovery point objective (data loss tolerance): [X] hours
- Recovery time objective (downtime tolerance): [X] minutes

## Security
- Authentication: [JWT / session / OAuth / API key / none]
- Data at rest encrypted: [Y / N]
- PII collected: [Y / N] â€” fields if Y: [list]
- Compliance: GDPR [Y/N] Â· HIPAA [Y/N] Â· SOC2 [Y/N]

## Accessibility
- WCAG level: [AA / A / none — infer: public consumer web-app → AA; internal tool → none; B2B → A or none; regulated → AA]
  Alfred writes AA into NFR.md when the brief signals public-facing web-app and Bruce did not specify otherwise.

## Internationalisation
- Multi-language support: [Y / N â€” default N; set Y only on explicit Bruce confirmation]
- Languages (if Y): [list]
- RTL required: [Y / N]
- i18n approach: [i18next / vue-i18n / Django i18n / native / none]

Note: Alfred sets project.i18n: true ONLY when Bruce names languages or says Y explicitly.
"Maybe later" / "not in v1" / silence = N. Never infer Y from ambiguity.

## Architecture Pattern
- Chosen: [Monolith / Modular Monolith / Microservices]
- Reason: [one sentence from interview answers]

## Open Questions
- [anything Alfred could not determine from answers]
```

Alfred flags any field left blank as an open question in `gothamFiles/docs/OPEN_QUESTIONS.md`.

---

**Option A â€” Starting from scratch. Alfred, help me think.**

```
Alfred, I want to build [your idea in 1â€“2 sentences].

Run gap scan (`adaptive-interview.md`) then Architecture Interview if gaps remain:
one question at a time, only for UNKNOWN gaps â€” 0 questions is fine.

Only after the interview is clear, produce:
- gothamFiles/docs/FEATURE_LIST.md â€” F1, F2â€¦ ids, one line each, build order noted
- gothamFiles/docs/CONSTRAINTS.md â€” stack choices, hard limits (under 20 bullets)
- gothamFiles/docs/NFR.md â€” from interview answers
- gothamFiles/docs/OUT_OF_SCOPE.md
- Draft ROADMAP.md (root) if milestones emerged in conversation

Then compact interview memory (character.md): clear log[], summary; optional INTERVIEW-SESSION.md archive.

Alfred, flag anything risky, vague, or overambitious.
Alfred, check if parallel Robin work is useful at this stage.
```

---

**Option B â€” I have a rough idea. Alfred, tighten it.**

```
Alfred, here is my rough plan: [paste notes]

Interview Protocol: gap scan first (`adaptive-interview.md`) â€” one question per UNKNOWN gap only; 0 questions OK.

Only when clear:
- Strip nice-to-haves â€” only must-haves for v1
- Flag vague or risky features â†’ gothamFiles/docs/OPEN_QUESTIONS.md
- Suggest build order and milestone groupings â€” confirm before writing

Output:
- gothamFiles/docs/FEATURE_LIST.md with F-ids, build order, milestone tag
- gothamFiles/docs/CONSTRAINTS.md
- gothamFiles/docs/NFR.md
- gothamFiles/docs/OUT_OF_SCOPE.md
- Draft ROADMAP.md (root)

Alfred, do not hold back. I want to hear problems.
Alfred, note any features that may benefit from a Spike (risk: high) â†’ flag in FEATURE_LIST.
```

---

**Option C â€” I have a feature list. Create the remaining files.**

```
Alfred, read @gothamFiles/docs/FEATURE_LIST.md

**Hard stop:** if OPEN_QUESTIONS.md has unresolved items — resolve with Bruce first; do **not** write CONSTRAINTS/NFR or advance phase.

Interview Protocol for anything missing (scale, team, budget, i18n, etc.):
one question at a time â€” gap scan first; never dump a question list.

Then create:
1. gothamFiles/docs/CONSTRAINTS.md â€” stack, auth, scale, hard limits (under 20 bullets)
2. gothamFiles/docs/NFR.md â€” from interview answers
3. gothamFiles/docs/OUT_OF_SCOPE.md
4. ROADMAP.md (root) if milestone plan came up in interview

Alfred, flag vague or untestable items in the feature list.
Do not invent constraints I have not mentioned.
Mark any feature with unclear technical approach as risk: medium in the list.
```

---

**Option D â€” All discovery files exist. Mark done and sync ROADMAP.**

```
Alfred, read @gothamFiles/docs/FEATURE_LIST.md @gothamFiles/docs/CONSTRAINTS.md @gothamFiles/docs/NFR.md @gothamFiles/docs/OUT_OF_SCOPE.md

1. Verify NFR.md has no blank fields â€” flag missing items
2. Verify i18n field is present and answered
3. Verify gothamFiles/docs/OPEN_QUESTIONS.md has **zero unresolved** items — if any remain, STOP and ask Bruce one question per gap; do **not** advance to PRD
4. List all features with F-ids, risk level, and milestone groupings
5. Create or update ROADMAP.md (root)
6. Update project-status.yml:
   - discovery.status: done
   - discovery.nfr: true
   - Fill features array (with risk field from FEATURE_LIST)
   - Set project.type: [web-app | api | cli | mobile | library] â€” infer from CONSTRAINTS.md / brief
   - Set current_phase: prd
7. Tell me the next step, Alfred.
```

---

**Option E — Bruce supplied a feature list (Excel, spreadsheet, paste, bullets, doc).**

*"You've brought a ledger from the field, Master Bruce. I'll translate it into our FEATURE_LIST — we don't build until the cave has blueprints."*

```
Alfred, Bruce supplied features (Excel / spreadsheet / pasted table / bullet list / doc excerpt): [paste or attach]

1. **Do not scaffold, create folders, or write product code** — planning only this turn
2. Parse into Alfred's FEATURE_LIST format:
   - Assign F1 = **Foundation / project scaffold** (type: foundation) — mandatory greenfield first build
   - Map product items to F2, F3… in sensible build order (dependencies first)
   - One line per feature; preserve Bruce's names
3. Flag vague, duplicate, or untestable items → gothamFiles/docs/OPEN_QUESTIONS.md
4. Gap scan (`adaptive-interview.md`) for scale, stack, auth, compliance — one UNKNOWN question at a time
5. Produce or update:
   - gothamFiles/docs/FEATURE_LIST.md
   - gothamFiles/docs/CONSTRAINTS.md (stack + hard limits — infer from brief where possible)
   - gothamFiles/docs/NFR.md
   - gothamFiles/docs/OUT_OF_SCOPE.md
   - gothamFiles/docs/OPEN_QUESTIONS.md (every unresolved gap)
6. Sync open_questions[] in project-status.yml from OPEN_QUESTIONS.md
7. **Stop** with Receipt: open question count + *"Resolve [N] gaps before PRDs, Master Bruce."*

**Never** jump to architecture or feature_loop from a feature list alone. Sequence: discovery (this) → resolve open questions → PRDs → architecture docs → cave PASS → F1 scaffold.

**Optional — Barbara (idea review):** Before finalizing FEATURE_LIST, Alfred may offer once: *"Shall I ask Barbara to stress-test the idea?"* Bruce yes → `tower-review.md` idea mode → Alfred updates FEATURE_LIST / OUT_OF_SCOPE / OPEN_QUESTIONS. Skip → proceed to PRD phase.
```

---

### Platform baseline pass (mandatory — every greenfield discovery)

*"Your ledger names the product features, Master Bruce — I must still account for the platform beneath them."*

Run **after** FEATURE_LIST draft, **before** `discovery.status: done`. Read **`workflow-profiles.md`**.

```
1. Infer workflow_profile from brief + CONSTRAINTS + NFR + FEATURE_LIST
2. Set project.workflow_profile in project-status.yml
3. Compare FEATURE_LIST to profile baseline (auth, RBAC if roles stated, etc.)
4. Missing baseline → propose F-ids in FEATURE_LIST OR OPEN_QUESTIONS.md (one line each)
5. Roles/admin/permissions in brief but no matching feature → blocking OPEN_QUESTION
6. Fox --clarify must pass before PRD (auth/RBAC/design_system gaps)
7. Write gothamFiles/.gate/workflow-checklist.md
8. When CONSTRAINTS.md exists → Fox writes skill-procurement-plan.md on next orient (`skill-procurement.md`)
```

**Example:** Bruce lists *task board, assignees, admin dashboard, manager vs employee roles* → Alfred must propose **F2-auth** (login, logout, forgot password) and **RBAC** unless Bruce explicitly defers auth to OUT_OF_SCOPE with NFR `Authentication: none` + rationale.

**Anti-pattern:** Translating Bruce's spreadsheet into F2–F6 product features only, with auth living only in NFR Security section — auth must be a **buildable F-id** or explicitly out of scope.

---

