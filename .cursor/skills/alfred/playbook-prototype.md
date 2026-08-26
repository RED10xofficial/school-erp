# Alfred — Prototype / PoC

> Engagement: **prototype**. Timeboxed learning. May be discarded. Not a stealth greenfield.

---

## Goal

Answer a binary question quickly. Promote to gotham only on Bruce *proceed*; otherwise archive and delete disposable branch.

---

## Setup

1. Set `project.engagement_mode: prototype`.
2. Set `project.prototype_path` (default `prototypes/`) — disposable tree Fox Lock allows.
3. Write `gothamFiles/docs/prototypes/P-NNN.md`:

- Question to answer (one sentence)
- Timebox (hours or end date)
- Success signal (binary)
- Disposable path / branch name (must match `prototype_path`)

4. Prefer `explore` until the question is locked; then thin scaffold **only under `prototype_path`**.

---

## During

- No FEATURE_LIST mandatory until promote
- No demo_approved product claims
- **Fox Lock** denies product/main source edits outside `prototype_path` until promote
- Fox verify optional for throwaway spikes; `--smoke` preferred when UI question
- Stop when timebox hits — Alfred reports learning, not unfinished features

---

## Fox gates (prototype)

| Action | Fox |
|--------|-----|
| Disposable edits | Fox Lock allows only under `prototype_path` |
| Learning captured | Write findings to `P-NNN.md` — no yaml product stamps |
| Promote | Cave + PRD chain required after promote — no shortcut |

---

## Exit

| Bruce says | Alfred does |
|------------|-------------|
| *discard* / *throw away* | Archive `P-NNN.md` → `prototypes/archive/`; delete disposable branch if safe; clear engagement |
| *promote* / *proceed to build* | Set `project.prototype_promoted: true`, engagement `greenfield` or `hybrid`; normalize learnings into FEATURE_LIST + CONSTRAINTS; start kickoff/discovery properly |
| *extend timebox* | Update P-NNN; one confirm only |

---

## Will not

- Quietly graduate prototype code into production paths without promote (Fox denies)
- Skip cave/PRD after promote
- Keep prototype engagement after promote
