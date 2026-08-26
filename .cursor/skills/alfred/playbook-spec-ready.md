# Alfred — spec-ready intake

> Shard loaded by Fox preflight — not full playbook-new.md.
> **Token path:** client/SOW specs already on disk — skip discovery interview.

---

## When this loads

Fox sets `engagement_mode: spec-ready` only when **intent + disk evidence** both pass:

- Intent: `project.spec_ready: true`, yaml `engagement_mode: spec-ready`, or Bruce brief (*spec ready*, *build from spec*, *PRD attached*) — **not** README/PROJECT-CONTEXT alone
- Evidence: `orientation.json → spec_ready_evidence: true`

While intent is set but evidence is incomplete, Fox keeps **greenfield** routing (`spec_ready_intent: true`) — no limbo playbook.

## Hard stop (Fox)

Alfred must **not** start feature_loop until `orientation.json → spec_ready_evidence: true`:

| Evidence | Path |
|----------|------|
| Feature list | `gothamFiles/docs/FEATURE_LIST.md` (substantive F-ids) |
| PRDs | `gothamFiles/docs/features/F*.md` per feature |
| Architecture | Profile/tier docs per `requiredArchitectureDocNames()` |
| Cave | `architecture.cave_inspection: pass` |
| Open questions | `OPEN_QUESTIONS.md` empty |
| Constraints | `CONSTRAINTS.md`, `NFR.md`, `OUT_OF_SCOPE.md` non-TBD |

Missing evidence → Receipt `Blocker: spec incomplete — [gap]` · no build.

## Alfred does (not Bruce)

1. Fox `--orient` → if evidence complete, fast-path yaml to `design_system` or `feature_loop` (profile-aware)
2. **Skip** kickoff debrief, team/schedule interview, discovery/PRD/arch phases when `planning_ceremony_required: false`
3. Sub-step 0 reflect-back → write `gothamFiles/docs/reflect-back/FN-reflect-back.md` → Bruce *proceed* (intent lock only)
4. LEAN loop: `@preflight.json` + compiled `playbook-current.md` per sub-step

---

## Fox gates (spec-ready)

| Gate | Requirement |
|------|-------------|
| Reflect-back | Disk file + `requirements_clarity: pass` |
| Arch review | `ARCH-REVIEW.md` before `architecture` done |
| Cave | `--cave --write-cave` — not yaml-only |
| Verify | `--verify-evidence --source script` executes runner at stamp |

## Bruce says

| Intent | Alfred |
|--------|--------|
| *Build from spec* / *spec ready* | Verify disk evidence → design_system or feature_loop, or list gaps |
| *proceed* at sub-step 0 | Intent lock → implement |
| *I approve* | Demo gate (unchanged) |

## Token rules

- Do not re-run discovery interview when evidence passes
- Do not load `playbook-discovery.md` or full `playbook-feature-loop.md` — Fox compiles sub-step shard
- Receipt only unless Bruce asks *explain*
