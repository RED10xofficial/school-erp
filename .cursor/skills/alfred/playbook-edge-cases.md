# Alfred — Edge case harvest (on demand)

> Load during **PRD phase** after happy-path ACs, and during **discovery sub-step 0** after grill.
> Converts non-obvious failure modes into numbered ACs so they reach TRACEABILITY and tests.
> Do not load in bat-signal or NANO unless Bruce asks.

---

## Purpose

Alfred's PRD template has an `## Edge Cases & Error States` section but no systematic generation process.
This shard gives Alfred a checklist to run against every feature before the PRD is finalised.

**Rule:** Edge cases that could cause data corruption, silent wrong behaviour, or security exposure → **numbered ACs** in the PRD.
Edge cases that are UX cosmetic or obviously guarded by the framework → **notes only** in `## Edge Cases & Error States`.

---

## Eight categories (Alfred filters to relevant ones per feature)

| # | Category | Probe questions |
|---|----------|-----------------|
| 1 | **Input validity** | Empty / null / too-long / wrong type / special chars / negative / zero — what happens at each extreme? |
| 2 | **Auth & permissions** | Unauthenticated request? Wrong role? Expired or tampered token? Accessing another user's resource (IDOR)? |
| 3 | **State conflicts** | Duplicate / replayed request (idempotency)? Concurrent edit of the same record? Already-deleted resource? Stale read before write? |
| 4 | **Boundary conditions** | First or last record? Exactly at the declared limit? Single item in a list? Page boundary (0, 1, last page + 1)? |
| 5 | **External failures** | Third-party API down or timeout? Partial / malformed response? Webhook not delivered? Queue full? |
| 6 | **Data integrity** | Missing FK? Orphaned record after parent delete? Cascade side-effects? Race between two writes? |
| 7 | **UX states** | Zero-data empty state? Loading / skeleton? Error message — what does it say and where? Multi-step flow interrupted midway? |
| 8 | **Volume / performance** | Response at realistic row count (from NFR.md scale)? N+1 query risk? Payload too large for client? |

---

## Per-feature harvest protocol

For each feature being written:

```
1. Read the feature's User Story and happy-path ACs.
2. Read SECURITY.md trust boundaries, NFR.md scale, and any external APIs named in ARCHITECTURE.md.
3. For each of the 8 categories, ask the probe question against THIS feature.
   - Skip categories with zero relevance (e.g. External failures when no external call exists).
4. List all triggered edge cases in a scratch block (not yet ACs).
5. Apply the AC promotion rule:
   - Data corruption risk          → AC (hard)
   - Silent wrong behaviour        → AC (hard)
   - Security / auth exposure      → AC (hard, also flag SECURITY section)
   - User-visible error handling   → AC when not covered by happy-path ACs
   - UX cosmetic / trivially safe  → note only
6. Append promoted cases as numbered ACs in ## Acceptance Criteria — label them [edge case].
7. Fill ## Edge Cases & Error States with the full list (AC-promoted + notes).
```

**AC label format:**

```
N. [edge case] <binary condition>
   Example: 7. [edge case] Submitting the form with an empty title returns HTTP 422 and displays "Title is required."
```

---

## Discovery-phase harvest (grill output)

When loaded after `grill-with-docs` in discovery sub-step 0:

1. Run the probe questions at the **domain level** — not per feature (features are not defined yet).
2. Record triggered edge cases in `gothamFiles/docs/EDGE_CASES.md`:

```markdown
# Edge Cases — discovery harvest
> Source: grill session [date]. Feed into PRD ACs at feature writing.

## [Domain area / concept]
- [edge case] — [risk type: data / auth / state / UX]
- …
```

3. Set `phases.discovery.edge_cases_harvested: true` in `project-status.yml`.
4. When PRD phase begins, Alfred loads `EDGE_CASES.md` alongside each PRD and promotes items that apply to that feature.

---

## TRACEABILITY wiring

Edge case ACs are **first-class ACs** — they get TRACEABILITY rows like any other:

```markdown
| F3 | 7. [edge case] Empty title → 422 | tests/items/create-edge.test.ts | POST /items |
```

Alfred writes the test stub at sub-step 2 alongside happy-path stubs.
Fox `--verify` blocks sub-step completion if edge case ACs have no TRACEABILITY row.

---

## After harvest

Alfred states in one receipt line how many edge cases were promoted to ACs per feature:

> *"Edge case harvest: F3 — 4 ACs promoted (input validity ×2, state conflict ×1, auth ×1). 3 notes only."*

Then continues to the next PRD or sub-step without asking for confirmation unless Bruce says *wait*.

---

## Category filter cheatsheet (skip when not applicable)

| Skip category | When |
|---|---|
| **Entire harvest** | Feature is `type: foundation` (F1) — scaffold ACs are stack-specific, not domain edge cases |
| External failures | Feature has no external API calls and no queue |
| Auth & permissions | Feature is fully public (NFR.md: Authentication: none) |
| Volume / performance | NFR.md scale < 1 000 users and no numeric p95 target |
| UX states | Feature is API-only (project.type: api, no frontend) |
| Boundary conditions | Feature has no lists, no limits, no pagination |

---

## Security section dedup rule

The PRD `## Security` checklist already captures: auth required, IDOR scope, concurrent access risk, OWASP tags.

**Do not double-write.** When a Category 2 (auth) or Category 3 (state/concurrent) finding is already expressed as a Security checkbox:
- Ensure the Security checkbox is filled correctly (do not skip it)
- Add an `[edge case]` AC **only if** the finding is not already covered by a happy-path AC *and* the failure would be silent or data-corrupting
- Do not add an `[edge case]` AC that simply restates the Security checkbox with different words

Example: PRD Security says `Concurrent access risk: Y — optimistic lock`. Do not also add `[edge case] Two users editing the same record simultaneously results in a conflict error` unless no AC already covers the conflict response.

---

## LEAN secondary-load note

`playbook-edge-cases.md` is loaded **within** the PRD phase turn — not as a phase switch.
LEAN rule (one shard per turn from `preflight.json → playbook`) still holds; this is an inline reference load, same as `engineering-gates.md` sections referenced mid-turn.
Alfred does not switch preflight or reload Fox between harvest and the rest of PRD writing.
