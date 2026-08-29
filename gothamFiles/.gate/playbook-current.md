# Playbook (compiled)

> Fox sub-step 4.5 only — full shard: `.cursor/skills/alfred/playbook-feature-loop.md`

## Prerequisites (hard stop — Fox enforces)

Alfred must **not** write scaffold, folders, `package.json`, or product code until **all** are true:

| Gate | Requirement |
|------|-------------|
| Discovery | `phases.discovery.status: done` · `FEATURE_LIST.md` exists · **F1 = foundation** |
| Open questions | `OPEN_QUESTIONS.md` has

### Sub-step 4.5 — Code review (adversarial — reviewer ≠ author)

*Even the finest work deserves a second pair of eyes before it leaves the cave, Master Bruce.*

**Prefer maker ≠ checker.** Read `orientation.json → adversarial_review` first:

- **`inline`** (laptop / `sequential_dispatch: true` / `max_parallel_tasks=1`) — **default on laptops.** Same-agent multi-persona review (independence reduced vs dual_task): voice Red Teamer, Security Auditor, Pragmatist as three full passes in this chat — not three sentences. Do **not** launch Bugbot/Security Task subagents. **Dissent quota:** at least **two non-overlapping objections** across the three passes before PASS; if all three agree with no distinct risks → re-run Red Teamer once: *"Strongest reason this still fails in production — 100 words."* **Hard gate:** write `gothamFiles/.gate/FN-review.json` with `review_method: "inline_fallback"` and `findings_count` (number; 0 if clean) before setting `code_review: true`. Also log `review_method: inline_fallback` in verify-last.json.
- **`dual_task`** — Fox dispatches two independent Task subagents (Bugbot + Security Review) in parallel. Alfred synthesises both reports. **Hard gate:** write `FN-review.json` with `bugbot_verdict`, `security_verdict`, `findings_count`, and `review_method: "dual_task"`.

**Fox dispatch when `adversarial_review: dual_task` only:**

```
BUGBOT SUBAGENT (Task -- subagent_type: bugbot, readonly: true, run_in_background: true):
  Full Repository Path: [workspace root]
  Diff: branch changes
  Change Description:
    feature/fN-[name] (modified) -- routes, handlers, schema, frontend components for FN

SECURITY SUBAGENT (Task -- subagent_type: security-review, readonly: true, run_in_background: true):
  Full Repository Path: [workspace root]
  Diff: branch changes
  Custom Instructions: Focus on auth middleware, OWASP top-10, input validation,
    secrets exposure, SQL injection, IDOR, rate limiting. Cross-check against
    gothamFiles/docs/SECURITY.md and gothamFiles/openapi/fN.yaml auth specs.
    Flag any gap between OpenAPI auth requirements and implementation.
```

**After review (either mode):**
- Merge findings; de-duplicate overlapping observations
- Apply all FAIL-severity findings in one pass -- Fox `--verify`
- CONCERNS findings: list in receipt with recommended action (max 5 lines)
- Log to `gothamFiles/.gate/FN-review.json`: `{ bugbot_verdict, security_verdict, findings_count, fixed_count, review_method }`
- Receipt: `Reviewers: [method] [PASS|FAIL] -- [N] findings fixed. Gate: PASS|CONCERNS|FAIL`
- Bruce never reads subagent briefs; Alfred never mentions skill names

**Full checklist** (Robin reviews against these — Alfred does not re-run if Robin PASS):

`
Alfred, read @gothamFiles/docs/features/FN-[name].md @gothamFiles/openapi/fN.yaml
(After architecture: use @.agents/skills/[project]/SKILL.md)

Review branch feature/fN-[name] against these criteria:

SECURITY
- [ ] Every endpoint in openapi/fN.yaml has its auth middleware applied per PRD
- [ ] All input fields flagged in PRD Security section are validated
- [ ] No secrets, tokens, or PII in logs or response bodies beyond what NFR.md approves
- [ ] Rate limiting wired if PRD Security section flags it

OWASP (check only the risks flagged in PRD Security → OWASP relevance field)
- [ ] **IDOR**: resource ownership verified — user can only access their own records (not just auth, but scope)
- [ ] **XSS**: user input never rendered as raw HTML; output encoding enforced (React escapes by default — flag `dangerouslySetInnerHTML`)
- [ ] **SQLi**: all DB queries use parameterized statements / ORM — no string concatenation in queries
- [ ] **CSRF**: state-changing requests require CSRF token or SameSite cookie + origin check
- [ ] **SSRF**: if feature accepts URLs as input — validate against allowlist, block internal IP ranges
- [ ] **Broken Auth**: session tokens have expiry; logout invalidates server-side session
(Skip OWASP rows where PRD Security → OWASP relevance = "none")

CONTRACT COMPLIANCE (contract drift check)
- [ ] No routes exist that are not in gothamFiles/openapi/fN.yaml
- [ ] Response shapes match openapi schemas exactly — no extra or missing fields
- [ ] All error status codes match openapi definitions
- [ ] All error responses use the standard shape from ARCHITECTURE.md → API conventions (no ad-hoc error formats)
- [ ] Rate limiting: if PRD Security → Rate limiting needed = Y, confirm middleware is wired — flag if absent
- [ ] List endpoints (returning arrays): pagination applied per ARCHITECTURE.md strategy — no unbounded array response
- [ ] New filter/sort columns: corresponding index declared in DATABASE.md and in the migration file
- [ ] Query review (§9.1): no N+1 on hot paths; pagination on lists; tenant filter when multi-tenant
- [ ] Multi-tenant (when declared): every query on tenant-owned data filters by tenant_id from context — no caller-supplied tenant_id trusted
- [ ] Concurrent access (when PRD Security → concurrent access risk = Y): shared resource uses atomic DB operation, optimistic lock, or queue — no unguarded read-modify-write
- [ ] DB connection pool (F1 check only): pool config is explicit (min/max/timeouts declared in code, not left at library defaults); pool-wait log event is wired
- [ ] Implementation matches PRD acceptance criteria

If 8+ files changed in this feature: run checkpoint walkthrough — what changed, blast-radius spots tagged [auth][schema][billing], 2–5 manual checks before demo.

CODE QUALITY
- [ ] Lint passes with zero errors
- [ ] Type-check passes (for typed stacks)
- [ ] No TODO or FIXME comments left unlogged — any found go to tech_debt[]
- [ ] No hardcoded config values — all env vars listed in ARCHITECTURE.md
- [ ] `.env.example` contains every env var used in code — no undocumented vars; no real secrets in the file
- [ ] No hardcoded Tailwind values — semantic tokens only per `tailwind-design.mdc`
- [ ] Typography and color from DESIGN-TOKENS via `@theme`, not framework defaults
- [ ] Headlines pass word-swap test; no slop blocklist patterns (design-tone.md)
- [ ] i18n (when `project.i18n: true`): zero hardcoded strings, RTL logical CSS, plural via library — per `engineering-gates.md` §11

RESPONSIVE & PLATFORM (pick every section that matches `delivery_surfaces` — workspace may run more than one)

**web** (`web` in `delivery_surfaces` or type `web-app`, when context ≠ desktop-only):
- [ ] Layout at 375px, 768px, 1280px — no overflow or broken grid
- [ ] Touch targets ≥ 44px at mobile viewport
- [ ] Tables scroll or collapse on small screens

**mobile** (`mobile` in `delivery_surfaces` or type `mobile`):
- [ ] Safe area respected (notch, home indicator) on primary screens
- [ ] Touch targets ≥ 44pt on all interactive elements
- [ ] Tested on at least one physical device or accurate simulator frame
- [ ] Tab bar / stack nav matches DESIGN.md navigation pattern
- [ ] Demo evidence: `gothamFiles/.gate/demo-FN/smoke-checklist.json` with `platform: mobile` + screenshots

**desktop** (`desktop` in `delivery_surfaces` or type `desktop`):
- [ ] Min window width from DESIGN.md — layout does not clip
- [ ] Keyboard focus order logical; primary actions reachable without mouse
- [ ] Demo evidence: smoke checklist with `platform: desktop` + window screenshots

**All UI surfaces:**
- [ ] No fixed-width containers that clip (`width: 347px` → `max-w-full` / flex)

ACCESSIBILITY (when NFR.md WCAG ≠ none)
- [ ] All interactive elements reachable via keyboard (Tab order logical)
- [ ] Focus ring visible on every focused element (no `outline: none` without replacement)
- [ ] All images have `alt` text; decorative images have `alt=""`
- [ ] Form inputs have associated `<label>` or `aria-label`
- [ ] Error messages announced to screen readers (`role="alert"` or `aria-live`)
- [ ] Touch targets ≥ 44×44px on interactive elements
- [ ] Page has `<h1>` and heading hierarchy is logical (no skipped levels)
- [ ] Skip-to-content link present (if page has nav + main content)

OBSERVABILITY
- [ ] Critical path has INFO log
- [ ] All error branches have ERROR log
- [ ] Sentry (or equivalent) capturing unhandled exceptions

EXTERNAL API (when feature calls external services)
- [ ] All external calls have explicit timeout
- [ ] Transient errors (429/5xx) have retry with backoff (max 3, exponential)
- [ ] External failure returns graceful response — not unhandled exception
- [ ] API keys from env vars only — not hardcoded
- [ ] Slow call logged as WARN per OBSERVABILITY.md threshold

SCOPE
- [ ] No tables, routes, or components outside FN scope
- [ ] No features in `gothamFiles/docs/PROPOSED.md` silently added

For any issue found: describe it and the corrected approach. Do not fix silently.
For any TODO/FIXME found: add to project-status.yml tech_debt[].
If all checks pass: generate PR description and confirm ready for demo.

PR description (write to `gothamFiles/.gate/FN-pr.md`):
```markdown
## FN — [Feature Name]

**User story:** [from PRD]

**Changes**
- [backend: what routes/handlers added]
- [frontend: what screens/components added]
- [schema: migrations if any]

**ACs covered:** [list from PRD — all must be present]
**Security:** [auth middleware, input validation, rate limiting — or "none required"]
**Test evidence:** [N/N tests pass · coverage N%]
**Breaking changes:** [none | describe if openapi_breaking_change: true]
**Manual verification:** [2–3 steps reviewer should test]
```

Update project-status.yml features[FN].code_review: true
```

**Plugin degradation (`workflow-calibration.md` §17):** when Impeccable missing but `impeccable_required`, run manual checklist above + design-tone.md; receipt documents manual pass — Fox design-gate CONCERNS until stamp or Bruce sets `impeccable_required = false`. When Superpowers missing but `superpowers_strict`, receipt notes TDD evidence from manual red-green — no false PASS.

---
