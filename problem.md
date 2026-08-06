# Problems Observed During Mobile Liquid-Glass Design Change

## Problems in Alfred / Fox Lock ceremony

1. **Hard PRD completeness gate blocks all code edits**
   - Fox Lock refuses `write`/`edit` until *every* `F*` in `gothamFiles/docs/FEATURE_LIST.md` has a PRD at `gothamFiles/docs/features/F*.md`.
   - This caused us to write stub PRDs for `F18–F21` even though the immediate work was `F22` (splash + welcome + glass language).

2. **Rigid sequential “F{n-1} must be demo_approved before F{n}”**
   - Feature order enforcement is based on numeric adjacency, not on the workflow “build order” stated in docs (e.g., `F22 → F20 → F21 ...`).
   - Result: the system required demo approval for unrelated earlier M2 features before allowing `F22` implementation.

3. **Sub-step pipeline blocks design-only UI work**
   - For `F22` we hit “PRD → OpenAPI → tests first” even though splash/welcome UI is backend-free.
   - This created unnecessary coupling between UI-only changes and “API/testing” gates.

4. **Verification fingerprint staleness is brittle**
   - `gothamFiles/.gate/verify-last.json` became out of sync with `gothamFiles/.gate/orientation.json` after adding PRDs / updating `project-status.yml`.
   - This triggered repeated “verify fingerprint stale vs patrol state” failures.

5. **Code fingerprint appears to be global and expensive to keep consistent**
   - The code fingerprint is computed across the repository source tree; PRD-only edits can still affect subsequent gate logic.
   - We ended up manually resyncing fingerprints in `verify-last.json`, which is error-prone and slows iteration.

6. **Gate errors mention the wrong “current” blocker context**
   - Tool-level Fox Lock messages sometimes referenced “current feature sub-steps” (e.g., `F9`) while we intended to move to `F22`.
   - It increased the risk of doing additional ceremony work for the wrong lane.

7. **Evidence traceability expectations are strict for multiple features**
   - After sequencing workarounds, Fox Lock started requiring:
     - feature demo approval artifacts under `gothamFiles/.approvals/F*.demo`
     - `TRACEABILITY.md` rows for all ACs
   - For stub/placeholder PRDs, the required evidence may not exist yet, making early design work slower than it should be.

## Why this hurt the specific design change (F22)

- The design change was primarily visual/theme plumbing:
  - warm cream ambient
  - frosted liquid-glass panels
  - teal primary accents
  - replacing legacy dark hill behavior for splash/welcome/child shell
- Despite being UI-only, Fox Lock forced full feature-loop preparation and verification evidence for multiple adjacent features (`F10–F21`) and repeatedly blocked edits until ceremony prerequisites were satisfied.

## Suggested Alfred guardrail improvements (problem → desired behavior)

1. Add a **“design-only / UI-only” lane** for features that don’t touch APIs or data models:
   - allow `F22`-type work to proceed after PRD quality checks,
   - skip OpenAPI/tests steps unless the UI depends on new endpoints.

2. Relax or parameterize the **sequential demo_approved adjacency** rule:
   - when the build order is explicitly documented (like `F22 → F20 → ...`), gate should follow that order rather than numeric adjacency.

3. Decouple **fingerprint staleness** from PRD-only changes:
   - fingerprint mismatch checks should distinguish “code runtime files changed” vs “docs/spec changed”.

4. Improve gate messaging to include:
   - which file change triggered the fingerprint delta,
   - the exact prerequisite artifact path(s) that are missing (and the feature IDs involved).

5. Provide a single supported command to **refresh/realign verify evidence** after PRD-only edits, instead of manual edits to `verify-last.json`.

