# Alfred — Design revision sweep (L3)

> Load when Bruce asks for a global redesign / full layout or brand shift, or when
> `gothamFiles/.gate/design-sweep.json` has `status: active`.
> **Alfred proposes the plan to Bruce** — Bruce never has to dictate the ceremony.

---

## Detect (L3)

Treat as **L3 design revision sweep** when Bruce’s intent is global look/layout, e.g.:

- *change the entire design* / *redesign everything* / *new look and feel*
- *glassmorphism* / *new layout system* / *new brand* / *reskin the app*
- *change the whole UI* / *new visual direction* / *L3*

**Not L3:** one screen polish → nano / bat-signal / L1. Pattern tweak across shared components only → L2 (still may use a short sweep if many unique screens).

Do **not** open a new product F-id or run OpenAPI/backend for L3.

---

## Alfred speaks first (stage: `proposed`)

On detect, **before any UI code**:

1. Inventory shipped UI features (F-ids with screens / `frontend` or `demo_approved`)
2. Write / refresh `gothamFiles/.gate/design-sweep.json` from the stub schema (`templates/design-sweep.json.stub`)
3. Set `stage: proposed`, `status: active`, brief = Bruce’s ask
4. Pointer in `project-status.yml`:

```yaml
design_sweep:
  status: active
  path: gothamFiles/.gate/design-sweep.json
  stage: proposed
```

5. **Tell Bruce** (butler voice, short — adapt numbers from inventory):

```
Master Bruce — that is an L3 design change (global look and layout).

To avoid burning a full F1–F[n] pass on the wrong direction, I propose:
1. Inventory screens (shared shell vs unique).
2. Update the design system + shared shell + [N] reference screens only.
3. Stop for your approval of the direction.
4. Only then propagate app-wide. If many screens remain, I will pause at checkpoints so we can continue next session.

Nothing else of F1–F[n] will be touched until you agree.
Say *proceed* to accept this plan, or tell me what to change.
```

6. **Stop.** Do not edit product UI until Bruce says *proceed* / *agree* / *go*.

---

## Stages (state machine)

| Stage | Alfred does | Bruce gate |
|-------|-------------|------------|
| `proposed` | Plan only; persist config | *proceed* / *agree* |
| `direction_lock` | DESIGN docs → tokens → `@theme` → shared shell → reference screens (count from `alfred.toml` → `design_sweep_reference_screens`, default **2**) | — |
| `direction_demo` | Running app on shell + refs; design-gate on those surfaces | *I approve* or patches |
| `propagate` | Remaining **inherited** screens in chunks of `design_sweep_checkpoint_every` (default **3**) | — |
| `checkpoint` | Persist progress; Receipt with resume line | *continue* / *proceed* |
| `unique` | Screens marked `unique` one-by-one (optional after inherit pass) | *I approve* per unique screen when listed |
| `done` | Bump acks; clear active sweep | — |

Config knobs live in repo-root **`alfred.toml`** (not Bruce vocabulary):

```toml
design_sweep_reference_screens = 2
design_sweep_checkpoint_every = 3
```

---

## After Bruce agrees (*proceed*)

1. `stage: direction_lock`
2. Complete inventory in `design-sweep.json`:
   - `screens[]` with `id`, `route`, `feature` (F-id), `kind: shared|reference|inherited|unique`, `status: pending|done`
   - Pick **reference** screens (default 2): one primary shell surface + one dense/form-like screen when possible
3. Update `DESIGN.md` → `DESIGN-TOKENS.md` → `DESIGN_SYSTEM.md`; bump `phases.design_system.revision`
4. Implement shared shell + reference screens only
5. `stage: direction_demo` → invite Bruce — **do not** propagate yet

On direction *I approve* (after patches if any):

1. Re-baseline visuals for shell + refs; stamp design-gate for affected F-ids as needed
2. `stage: propagate` — work through `inherited` (and then `unique`) pending screens
3. After every `design_sweep_checkpoint_every` completed screens (or end of chat / context rotate): set `stage: checkpoint`, save JSON, Receipt:

```
Done · Design sweep checkpoint [k]/[total] · Gate · waiting continue
Next: say *continue* — remaining: [routes…]
```

4. On *continue*: resume `propagate` / `unique` from `design-sweep.json` (Fox orient exposes `design_sweep`)
5. When all screens `done`: `stage: done`, `status: done`; set each feature’s `design_revision_acked` to current revision; `design_sweep.status: done` in yaml

---

## Persistence (required)

**Source of truth:** `gothamFiles/.gate/design-sweep.json`

Alfred updates this file on every stage change and checkpoint. Session resume = Fox `--orient` → `orientation.json → design_sweep` → continue lowest incomplete stage. Never rely on chat memory alone.

Keep product `demo_approved` / OpenAPI / backend **unchanged**. Only design evidence and `design_revision_acked` move.

---

## Hard rules

- No OpenAPI, backend, or new product F-id for the sweep
- No app-wide propagate before direction *I approve*
- No silent skip of `proposed` or `direction_demo` gates
- Checkpoints are mandatory when pending screens remain and chunk size is reached, or when Fox marks context DEGRADING/ROTATE
- Append a short `pivot` / note line to `PIVOT-LOG.md` when Bruce accepts the L3 plan (`triggered_by: design_sweep`)

---

## Phrases Bruce may use (Alfred still owns the plan)

| Bruce | Alfred |
|-------|--------|
| *change entire design* / *glassmorphism* / *new layout* | Detect L3 → stage `proposed` → speak plan → wait |
| *proceed* / *agree* (while `proposed`) | Start `direction_lock` |
| *I approve* (while `direction_demo`) | Start `propagate` |
| *continue* / *proceed* (while `checkpoint`) | Next chunk |
| *I approve* (while `unique` on one screen) | Mark that screen done → next unique or `done` |
| *Wait* | Pause; leave JSON as-is |
| *What's next?* | Report `design_sweep.bruce_next` from orient — do not invent work |

---

## Related

- Tier meanings and local patches: `design-tone.md` (L1/L2/L3)
- Bruce-facing summary: propose direction-lock in chat (≤4 lines) — do not load COOKBOOK for this
- Fox: `orientation.json → design_sweep`
