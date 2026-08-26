# Alfred — PRD phase

> Shard loaded by Fox preflight — not full playbook-new.md.
> Bruce never reads this; Alfred loads one shard per phase.

---

## PHASE: prd

*"A feature without acceptance criteria, Master Bruce, is an invitation for misunderstanding."*

**File produced:** `gothamFiles/docs/features/FN-[name].md` — one per feature.

**Alfred checks:** vague acceptance criteria — rewrites to binary pass/fail and flags. Security section blank — flags before loop begins. Feature has risk: high — notes that a Spike will be needed.

---

### PRD Document Template

Each `gothamFiles/docs/features/FN-[name].md` must contain:

```markdown
# FN — [Feature Name]

## User Story
As a [user type], I want [action] so that [value].

## Acceptance Criteria
1. [Binary condition — passes or fails, no ambiguity]
2. [Binary condition]
…

## Screens
- [screen-name] → route `/path` · components: [from DESIGN_SYSTEM] · AC: [number(s)]
  | [Figma URL if provided]
(Alfred fills this during Design prep sub-step 0 — leave blank at PRD phase)

## Edge Cases & Error States
(Populated by playbook-edge-cases.md harvest — do not fill manually)
- N. [edge case] <binary condition promoted to AC above>
- [note] <cosmetic or framework-guarded case — not an AC>

## Architecture class
- Class: [crud | realtime | fan-out] — from FEATURE_LIST ## Feature architecture signals
- Peak load (this feature): [concurrent users + write rate — copy from NFR capacity row or state unknown]
- Write path (planned): [sync DB | async queue | pub/sub | TBD — spike required]
- Read path (planned): [REST poll | SSE | WebSocket | cursor feed]
- ADR required: [Y/N — Y when class ≠ crud and write path chosen]

(Omit section body when class is crud — heading with `Class: crud` only.)

## Non-functional (this feature)
> Required when Architecture class is realtime or fan-out.

- p95 latency target: [< X ms for hot path]
- Sustained write rate: [< Y msg/s without error]
- Fan-out ceiling: [recipients per broadcast — fan-out only]
- Degradation: [what happens when rate exceeded — throttle / queue / drop with metric]
- Load test stub: [tests/load/fN-[slug].js — path TBD at architecture]

## Security
- [ ] Auth required: [Y / N — if Y: role]
- [ ] Auth scope: [user owns resource / admin only / public]
- [ ] Input fields at risk: [list or "none"]
- [ ] Sensitive data in response: [Y / N — fields if Y]
- [ ] File upload involved: [Y / N]
- [ ] Rate limiting needed: [Y / N]
- [ ] OWASP relevance: [IDOR / XSS / SQLi / CSRF / none]
- [ ] Concurrent access risk: [Y / N — if Y: describe shared resource and required isolation — atomic DB op / optimistic lock / queue]

## Feature flag
- Required: [Y / N]
- Flag key: [e.g. `ff_user_profile` — snake_case, feature-prefixed]
- Default: [on / off]
- Rollout: [all / percentage / role-based]
- Cleanup milestone: [M[N] — when to remove the flag after full rollout]

(Leave blank if N — Alfred skips flag wiring in sub-step 3 + 4)

## Analytics
|- Tool: [PostHog / Plausible / Mixpanel / Amplitude / none]
|- Events to track (one per meaningful user action):
  - `[feature]_[action]` — e.g. `user_profile_updated` — trigger: user clicks save
  - `[feature]_[action]` — e.g. `user_profile_viewed` — trigger: screen loaded
|- Key metric this feature should move: [metric]
|- Success criterion: [binary target, e.g. "save completion rate >= 80%"]

(Leave blank if none — internal tools / CLI / library may skip. For SaaS/web apps, Alfred fills at least one event.)

## Out of Scope (this feature)
- [What is explicitly not covered here]

## Risk
- Level: [low / medium / high]
- If high: reason and unknowns → Alfred flags for Spike sub-step 0.5
```

---

**Option A — Alfred, write PRD for all features.**

```
Alfred, read @gothamFiles/docs/FEATURE_LIST.md @gothamFiles/docs/CONSTRAINTS.md @gothamFiles/docs/NFR.md

**Hard stop:** if OPEN_QUESTIONS.md has unresolved items or open_questions[] is non-empty — resolve with Bruce first; do **not** write PRDs yet. Run Fox `--clarify`.

For EACH feature create gothamFiles/docs/features/FN-[name].md using the PRD template.
- User story: one sentence, testable value
- Acceptance criteria: numbered, binary pass/fail
- Security section: fill all fields — no blanks
- Risk level: assess from feature description and NFR.md

Alfred, flag any criterion that cannot be tested as written — rewrite it.
Alfred, check if 3+ features can be written in parallel by Robins.
Do NOT add features not in FEATURE_LIST.md.
Unknowns → gothamFiles/docs/OPEN_QUESTIONS.md
Suggestions → gothamFiles/docs/PROPOSED.md only

**Edge case harvest (mandatory after happy-path ACs):**
Load playbook-edge-cases.md and run the per-feature harvest protocol.
Promote non-obvious failure modes to numbered [edge case] ACs.
Fill ## Edge Cases & Error States with the full list.
If gothamFiles/docs/EDGE_CASES.md exists (from discovery grill), load it and apply relevant items first.
Receipt one line per feature: "Edge case harvest: FN — N ACs promoted."

**Feature architecture grill (mandatory when architecture_class ≠ crud):**
After edge-case harvest, for each realtime/fan-out feature:
1. Fill ## Architecture class and ## Non-functional from FEATURE_LIST signals + NFR capacity profile
2. If write path is TBD → set `risk: high` and flag spike in FEATURE_LIST
3. Offer **technical** Tower review once per hot feature (`tower-review.md` — per-feature mode; Barbara + Jason duo, kill criteria on write path)
4. Receipt: "Architecture grill: FN — class realtime, write path [X], spike [Y/N], tower [done|skip|split]"

Done when one file per F-id exists, security section filled, edge cases harvested, architecture sections filled for hot features.
Update project-status.yml prd.features_covered list.
```

---

**Option B — Alfred, write PRD for one feature only.**

```
Alfred, read @gothamFiles/docs/FEATURE_LIST.md @gothamFiles/docs/CONSTRAINTS.md @gothamFiles/docs/NFR.md

Create gothamFiles/docs/features/F[N]-[name].md using the PRD template.
Fill every section including security. Assess risk level.
Flag vague criteria and correct them.

**Edge case harvest (mandatory after happy-path ACs):**
Load playbook-edge-cases.md and run the per-feature harvest protocol.
Promote non-obvious failure modes to numbered [edge case] ACs.
Fill ## Edge Cases & Error States with the full list.
If gothamFiles/docs/EDGE_CASES.md exists (from discovery grill), apply relevant items first.

Unknowns → gothamFiles/docs/OPEN_QUESTIONS.md
```

---

**Option C — Alfred, verify PRD against feature list.**

```
Alfred, read @gothamFiles/docs/FEATURE_LIST.md and all files in gothamFiles/docs/features/

Check:
1. Every F-id in FEATURE_LIST has a matching gothamFiles/docs/features/ file
2. Every AC is binary pass/fail — flag vague ones
3. Security section filled for each feature — flag any blank
4. Any file in gothamFiles/docs/features/ NOT in FEATURE_LIST → flag as scope creep
5. ## Edge Cases & Error States is non-empty for every non-F1 PRD — flag any that still show the placeholder
6. At least one [edge case] AC exists per non-F1 feature (or note reason none were promoted)
7. FEATURE_LIST domain-completeness resolutions that name an F-id have a PRD — flag orphan F-ids
8. Fox will FAIL architecture/cave if non-F1 PRDs lack edge-case harvest (`[edge case]` AC or Edge Cases `None — rationale`)

Report. Do not fix — report only.
Update project-status.yml prd.features_covered and prd.status.
```

---

**Option D — Alfred, validate all PRDs (cave inspection prep).**

```
Alfred, read @gothamFiles/docs/FEATURE_LIST.md and all @gothamFiles/docs/features/

Validate every PRD against Alfred's template checklist.
For each non-F1 feature, also check: edge case harvest present -- ## Edge Cases non-empty and at least one [edge case] AC -- flag MISSING if absent.
Output: gothamFiles/docs/PRD-VALIDATION.md — findings only (PASS per file or list issues).
Do not rewrite PRDs unless I ask.
```

---

**Option E — Alfred, update PRD for one feature.**

```
Alfred, read @project-status.yml @gothamFiles/docs/features/F[N]-[name].md @gothamFiles/openapi/fN.yaml @gothamFiles/docs/ARCHITECTURE.md

Change requested: [describe]

1. Surface conflicts with OpenAPI, architecture, or other PRDs before editing
2. Apply change to PRD only after I confirm
3. List which sub-steps must re-run (openapi, tests, backend, frontend, etc.)
```

---

\r\n\r\n**Fox --clarify gate (mandatory before PRD loop begins):** Alfred runs Fox scan before PRD phase. Surfaces up to 5 blocking gaps in one turn. Bruce resolves; gaps go to OPEN_QUESTIONS.md. Skip when prd.clarify_done: true.
