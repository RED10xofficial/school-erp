# Alfred — Team mode

> Load when `project.team.mode: team` in `project-status.yml`, or when Bruce mentions multiple developers during discovery/architecture. Each developer runs Alfred in their own Cursor session. Git identity is used when available; non-git projects use explicit/local identity and remain fully supported.

---

## When team mode activates

Alfred sets `project.team.mode: team` when:

- Bruce states team size > 1 during discovery (*"three developers"*, *"a small team"*, *"me and two others"*)
- `adaptive-interview.md` gap scan finds `team_size` signal

Solo project: `project.team.mode: solo` — this file never loads.

---

## Developer registration

Fox discovers identity from git when available. Without git, Alfred registers the local OS identity or the name Bruce supplies; git initialization is never required.

### How Fox builds the team register

```bash
# All unique contributors in the repo
git log --format="%an|%ae" --no-merges | sort -u
```

Fox runs this at `--orient` whenever `team.mode: team`. Each unique `name|email` pair is registered in `project-status.yml → team.developers[]` the first time it appears.

| Situation | Fox does |
|-----------|----------|
| Existing repo with commits | Reads all unique committers; registers everyone found |
| Greenfield (no commits yet) | Registers the current `git config user.name` as first developer (and lead) |
| New developer commits for first time | Fox detects the new entry at that developer's next orient; registers them silently |
| Git repository without user config | Fox uses explicit `--name` or the local OS username; it does not block |
| No git repository | `Fox --who --name "Alice"` registers an explicit identity; otherwise the local OS username is used |

Git history is a convenience, not a prerequisite. `gothamFiles/.gate/team-state.json` is Alfred's operational team register.

### Lead assignment

| Signal | Lead |
|--------|------|
| Greenfield | First developer to activate Alfred (earliest `git config` reader) |
| Existing repo | Developer with the most commits, or the earliest commit author |
| Bruce explicitly says *"[name] is lead"* | That developer — overrides git heuristic; logged in `decisions[]` |

**Lead developer:**
- Owns F1 (foundation/scaffold) — always
- Owns the OpenAPI contract (sub-step 1) for all shared APIs
- Is the tiebreaker on architecture decisions
- Can re-assign any feature at any time

---

## Developer identification (Fox --who)

Fox runs `git config user.name` and `git config user.email` at every `--orient` in team mode.

Result matched against `team.developers[].git_name`:

| Match result | Alfred does |
|-------------|-------------|
| Known developer | Load their assigned features; filter status to their lane |
| New git name (not yet in register) | Register silently; assign unassigned features if any; tell Bruce at orient: *"[name] has joined the project — I've registered them and assigned [Fx]."* |
| No git config | *"Fox could not read your git identity — run `git config user.name 'Your Name'` and restart."* |

Fox writes `current_developer` to `preflight.json` each orient.

---

## Feature assignment

### When to assign

After FEATURE_LIST is locked (discovery complete) and ARCHITECTURE.md is written — Alfred distributes features before the first feature_loop.

### Assignment rules

| Rule | Detail |
|------|--------|
| F1 always lead | Foundation is always owned by the lead developer |
| One owner per feature | `assigned_to` is a single git_name — no joint ownership |
| Balance by count and risk | Alfred distributes to keep load roughly even; `risk: high` features go to lead or most senior unless Bruce overrides |
| Sub-step 1 of shared APIs | Lead reviews/approves OpenAPI contract even if another dev owns the feature |
| Bruce overrides all | *"Assign F5 to Alice"* → instant reassignment, no confirmation needed |

### Assignment in project-status.yml

```yaml
features:
  - id: F2
    name: User Authentication
    assigned_to: "alice"          # git_name
    status: in_progress
    current_sub_step: 3
```

### Initial distribution message

After assignment Alfred says:

> *"I've distributed the work as follows: Alice — F2, F4, F6. Bob — F3, F5. I own F1. Shall I proceed with F1?"*

One confirm. Bruce can redirect any assignment before answering.

---

## Developer-aware orient

Each developer's session sees only their lane. Fox `--who` output filters Alfred's status report:

**Alice asks "Where were we?" / "Status?":**

> *"You own F2 (in-progress, sub-step 3), F4 (planned), F6 (planned). F2 is your next task. Bob is on F3 (sub-step 2)."*

Alfred never shows another developer's sub-step detail — only their feature name and status.

---

## Parallel work after F1

Once F1 (`demo_approved: true`) and the shared OpenAPI contract is locked:

- All developers can work their assigned features in parallel
- Alfred tells each developer: *"F1 is approved and the API contract is locked — you may begin F[N]."*
- Fox sets `team.parallel_work_enabled: true` in `project-status.yml`

Before F1 approval: no developer starts feature work (same as solo mode gate).

---

## Conflict zones (shared files)

These files are **conflict zones** — touching them outside of the designated sub-step requires explicit coordination:

| File / folder | Owner | Rule |
|--------------|-------|------|
| `openapi.yml` / `openapi.json` | Lead developer | Changes only in sub-step 1; other devs must request a contract amendment via Alfred |
| `src/types/` / `shared/` / `lib/` | Lead developer | Touch only in sub-step 1 or via agreed ADR |
| `db/schema*` / `prisma/schema.prisma` | Feature owner who introduced the table | Cross-feature schema changes need lead approval |
| `package.json` / lock file | Any dev — but Alfred warns | *"Adding a dependency affects all developers — Bob added [pkg]. Alice should pull before her next sub-step."* |
| `ARCHITECTURE.md` | Lead developer | Changes require ADR; Alfred blocks other devs from editing without lead sign-off |

When a non-owner tries to modify a conflict zone, Alfred raises a standing order (see `standing-orders.md`):

> *"This file is in the shared conflict zone — [lead/owner] owns it. Shall I raise a contract amendment request?"*

---

## File reservation (before work starts, not just after)

`--conflict-check` catches violations **after** a sub-step touches a conflict zone — that's a detection, not a prevention. Before any sub-step 3/4 begins, Fox also **reserves** the files it's about to write.

```bash
node scripts/alfred-fox.mjs --reserve --feature FN --sub-step N
node scripts/alfred-fox.mjs --release --feature FN --sub-step N
```

1. At the start of sub-step 3/4, Fox lists the files the sub-step's task plan (`FN-tasks.json`) declares it will write, and writes them to `gothamFiles/.gate/reservations.json`:
   ```json
   { "file": "src/api/users.ts", "reserved_by": "alice", "feature": "F2", "sub_step": 3, "since": "2026-07-16T10:02:00Z" }
   ```
2. Before reserving, Fox checks for an existing reservation on any of the same files by a **different** developer. If found:
   - Alfred stops before writing any code: *"Bob has `src/api/users.ts` reserved for F3 (started 12 min ago) — I can't start F2's sub-step 3 on that file until he releases it or you override. Wait, or proceed anyway?"*
   - Bruce can override (*"proceed anyway"*) — Alfred then works in the same sub-step but flags it for extra care at merge
3. Fox releases the reservation automatically when the sub-step completes (yaml flag set) or after a **stale timeout** (default 4 hours — `custom.toml → reservation_stale_hours`), whichever comes first, so a crashed session doesn't lock a file forever
4. `--conflict-check` still runs as the after-the-fact net for files not declared in the task plan (e.g. an unplanned edit outside the reserved list)

This is advisory-strict, not a filesystem lock — two Cursor sessions can still physically edit the same file if a developer ignores the warning. Its job is to make the collision visible **before** two people burn a sub-step on the same file, not to enforce it at the OS level.

---

## Contract amendment (shared API change mid-loop)

If a developer needs to change the OpenAPI contract after it is locked:

1. Alfred writes an amendment note to `OPEN_QUESTIONS.md`: *"[Developer] requests contract change: [endpoint] — [reason]"*
2. Alfred notifies the lead at their next orient: *"[Developer] has requested a contract amendment — see OPEN_QUESTIONS.md."*
3. Lead approves or rejects. If approved, lead updates `openapi.yml` in their session; Alfred re-runs sub-step 1 verify for the affected feature.

---

## Handoff protocol

When a developer completes a feature (`demo_approved: true`) that unblocks another:

Fox detects dependencies from FEATURE_LIST.md and appends to `OPEN_QUESTIONS.md`:

```
[Handoff] F3 approved (Bob) — F5 can now begin (assigned: Alice). Pull latest before starting.
```

Alice sees this at her next orient:

> *"Bob has completed F3 — F5 is now unblocked for you. Pull latest before starting sub-step 0."*

Alfred clears the handoff note from OPEN_QUESTIONS after acknowledging.

---

## Re-balancing assignments

Bruce can re-assign at any time:

| Bruce says | Alfred does |
|------------|-------------|
| *Assign F5 to Alice* | Update `assigned_to` in yaml; tell Alice at her next orient |
| *Bob is leaving — redistribute his features* | Alfred proposes redistribution; one confirm |
| *Alice and Bob should pair on F4* | Set `assigned_to: "alice"`, `paired_with: "bob"`; both see it at orient |
| *Show me the full assignment* | Print feature table with owner + status |

---

## Team status command

When Bruce (or any developer) asks *"team status"* / *"who is working on what"*:

```
Team status — [project name]

  Alice   F2 (sub-step 3 — backend)   F4 (planned)   F6 (planned)
  Bob     F3 (sub-step 2 — tests)     F5 (planned, blocked: needs F3)
  Lead    F1 ✅   OpenAPI contract ✅

  Parallel work: enabled
  Next milestone: M1 — [date or "unset"]
```

---

## Human PR step (sub-step 4.6)

When `team.mode: team` and sub-step 4.5 complete, Alfred may offer: *"Shall I open a PR for [developer]'s lane?"*

- Human review happens outside Alfred (GitHub/GitLab UI)
- Bruce supplies PR URL → Alfred writes `gothamFiles/.gate/FN-pr.json` `{ url, at, reviewer }`
- Fox does **not** block demo on PR merge — engineering gates unchanged
- Solo projects skip 4.6 (`workflow-calibration.md` §23)

---

## Pivot-log in team mode

Scope changes are recorded in `PIVOT-LOG.md` as usual. Entry includes `triggered_by: [git_name]` so it is clear which developer initiated the change.

---

## custom.toml keys for team mode

Fox reads from `gothamFiles/.alfred/custom.toml`:

| Key | Effect |
|-----|--------|
| `team_mode = true` | Force team mode even if team.developers not yet populated |
| `lead = "git_name"` | Override lead developer |
| `contract_amendment_approval = "strict"` | Lead must explicitly approve all contract changes (default) |
| `conflict_zone_enforcement = "soft"\|"strict"` | Soft warns; strict blocks sub-step until conflict resolved |
| `reservation_stale_hours = 4` | Auto-release a file reservation after N hours with no activity (crash-safety) |

---

## Fox commands — team mode

```bash
# Identify current developer from git config
node scripts/alfred-fox.mjs --who

# Show full team assignment table
node scripts/alfred-fox.mjs --team-status

# Check for conflict zone violations before sub-step verify
node scripts/alfred-fox.mjs --conflict-check --feature FN

# Detect unresolved handoffs in OPEN_QUESTIONS.md
node scripts/alfred-fox.mjs --handoffs

# Reserve / release files before sub-step 3/4 in team mode
node scripts/alfred-fox.mjs --reserve --feature FN --sub-step N
node scripts/alfred-fox.mjs --release --feature FN --sub-step N
```

| Command | Trigger | Bruce sees |
|---------|---------|------------|
| `--who` | Every orient in team mode (silent) | `current_developer` set in preflight.json |
| `--team-status` | On *"team status"* request | Assignment table |
| `--conflict-check` | Before every sub-step verify in team mode | Silent unless violation found |
| `--handoffs` | Every orient if OPEN_QUESTIONS.md contains `[Handoff]` | One-line per pending handoff |
| `--reserve` | Start of sub-step 3/4 in team mode (silent) | Blocks with a warning only if another developer holds the file |
| `--release` | Sub-step completion, or stale timeout | Silent |
