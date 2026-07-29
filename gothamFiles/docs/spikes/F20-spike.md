# Spike: F20 Exam catalog & marks compare

## Unknown
- How to model a school-year exam catalog (`DefinedExam`) and link it to subject teacher publishes (`TeachingAssignment` marks) without leaking identifiers across roles.
- How to support parent “marks compare” UI with a stable ≤3-exam selection and predictable fetch shape (no extra pagination waterfall).

## Approaches
1. **Two-step: defined exam list → parent compare** — parent fetches ordered `DefinedExam[]` then fetches compare payload for selected exam_ids.
2. **Single compound endpoint** — server returns both the available catalog and compare payload in one call (bigger response, fewer round trips).
3. **Client-driven stitching** — separate endpoints for catalog and marks compare, stitched on-device.

## Recommendation
**Approach 2 (compound endpoint)** for v1 to minimize parent wait and keep ≤3 selection logic deterministic. Catalog ordering is server-owned; compare payload uses only de-identified marks aggregates.

## Architecture impact
- Confirms a stable parent-facing API response shape for `F18/F20` (home briefing → marks compare), and keeps DPDP constraints: no child identifiers needed in UI fetches beyond what the existing role scope already provides.

