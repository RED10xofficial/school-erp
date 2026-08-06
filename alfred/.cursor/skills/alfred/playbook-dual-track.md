# Alfred — Dual-track (build while discovery continues)

> Engagement: **dual-track**. Requirements still moving while feature_loop runs.
> Not stealth greenfield. Not open-ended scope creep. Freeze per milestone, then CR for new F-ids.

---

## Goal

Ship a frozen slice while parking true unknowns as `[discovery-backlog]`. After the first shippable demo, lock the active milestone — further **new** scope goes through `playbook-change-request.md`.

---

## Intake (same turn)

1. Set `project.engagement_mode: dual-track` (and `engagement_confirmed: true` if Bruce confirmed).
2. Ensure `FEATURE_LIST.md`, `PROPOSED.md`, and `OPEN_QUESTIONS.md` exist.
3. Tag backlog-only questions `[discovery-backlog]` — Fox ignores **only those** on feature_loop. Untagged open questions still block.
4. State once: *Engagement: dual-track — building M[n] while discovery backlog stays tagged.*
5. Continue lowest incomplete planned F-id (usually F1/F2). Do not invent features from chat alone — FEATURE_LIST or CR.

---

## Operating rules

| Rule | Detail |
|------|--------|
| **Build** | Normal feature_loop on planned F-ids |
| **Discover** | Answers → CONSTRAINTS / NFR / PROPOSED; deferrals → `[discovery-backlog]` in OPEN_QUESTIONS |
| **Freeze offer** | After first `demo_approved`, Fox sets `dual_track_freeze_offer` — Alfred asks *Freeze M[n] scope?* |
| **Freeze ladder** | 1 ship without freeze → CONCERNS; **2 ships without freeze → FAIL** until `milestones[].frozen: true` |

**When Fox blocks:** Alfred Receipt cites `workflow-calibration.md` §7 — *why* (freeze ladder), *Bruce action* (*Freeze M[n] scope?* or CR), and `orientation.json → dual_track_freeze_offer`.
| **New F-ids** | After first ship: F-ids in `features[]` but **not** on any milestone → treat as silent expand → **CR required** (or freeze then CR). Planned milestone members may finish. |
| **Backlog budget** | \>8 `[discovery-backlog]` items → CONCERNS — freeze or resolve before more discovery turns |
| **Discovery cap** | `loop_max_discovery_turns` applies only while `current_phase: discovery` |

---

## Freeze → CR

Bruce *freeze M1* / *freeze M[n] scope* → set `milestones[].frozen: true`.

Then:

- In-flight F-ids on that milestone may finish (Fox `milestone_freeze.allowed_features`).
- Further *add F…* / unlisted new F-ids → `playbook-change-request.md` + `.approvals/CR-NNN.cr`.
- Casual `scope-change.md` **add** is blocked under freeze (and under dual-track post-ship unlisted adds).

---

## Signals (infer dual-track)

*dual-track* · *requirements still changing* · *keep discovering* · *build while discovering* · *goalposts keep moving* · *scope keeps changing* · *client keeps changing* · *MVP isn't locked* / *MVP not locked*

Alfred may set engagement from these mid-greenfield — state once, then follow this playbook.

---

## Exit

| Bruce says | Alfred does |
|------------|-------------|
| *freeze M[n]* then steady build | Stay dual-track until backlog cleared; or set `greenfield` when OPEN_QUESTIONS has no blockers and PROPOSED is parked |
| *requirements locked* / *end dual-track* | Set `engagement_mode: greenfield` (or `bau` if post-ship); clear freeze-offer noise |
| Formal SOW delta | → `cr` playbook (may keep dual-track after archive if discovery continues) |

---

## Will not

- Leave dual-track with unbounded unfrozen ships (Fox FAIL at 2 demos)
- Silently add unlisted F-ids after first ship without CR or freeze
- Treat `[discovery-backlog]` tags as optional decoration — untagged questions still block
- Run full rediscovery from zero while feature_loop is healthy — append backlog, do not reset FEATURE_LIST
