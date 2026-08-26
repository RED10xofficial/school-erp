# Alfred — Day 1

One page. Full guide: `HOW-TO-USE.md`.

## Install

Requires **Node.js 18+**.

```bash
node .cursor/skills/alfred/install.mjs --install
```

**Windows (PowerShell):** run from the project root; deploy path is `cd alfred; node deploy.mjs`.

Reload Cursor once. Say **`Alfred ready`** in Agent.

## First message (rich brief wins)

```
Alfred — [idea] for [users]. Stack: [React, Node, …]. Constraints: [solo, no mobile, GDPR, …].
What's your opinion and how will we work?
```

Alfred delivers kickoff debrief → you say **proceed**.

## Tracks (Alfred picks — you don't)

| Track | When |
|-------|------|
| **nano** | 1 file, tiny fix |
| **bat-signal** | bug, ≤3 ACs |
| **gotham-lite** | ≤8 features only after discovery + all PRDs + architecture + cave PASS; stack declared; no compliance signal |
| **gotham** | default product |
| **oracle** | GDPR/HIPAA in NFR |

## Your job

| You say | When |
|---------|------|
| **proceed** | after kickoff debrief |
| **I approve** | after you tested a feature demo |

Everything else: Alfred runs.

## Enforcement (default now)

| Layer | Gate |
|-------|------|
| **Planning** | `alfred-pre-source` **denies** product/scaffold edits until cave PASS + feature_loop |
| **Yaml** | Gatekeeper on every `project-status.yml` edit (all phases) |
| **feature_loop** | Sub-step order enforced on source + yaml |

**Fast paths:** `bat-signal` (bug) · `nano` (≤1 file) — bypass source lock.

```bash
node scripts/alfred-gate.mjs          # after sub-steps (habit)
node scripts/alfred-gate.mjs --verify # after backend/frontend
node scripts/alfred-gate.mjs --strict # CI / pre-commit
```

## Feature loop (one feature at a time)

```
OpenAPI → tests (fail first) → backend → observability → frontend → review → demo
```

Contract-first. Fox spot-checks test claims. Stale verify blocks demo.

## Polyglot / yarn

- Lockfile → yarn/npm/pnpm auto-detected for verify
- Non-Node: add to `gothamFiles/docs/DX_SETUP.md`:

```markdown
## Verify commands
- lint: make lint
- test: pytest -q
```

## Parallel work

Robin and Wave dispatch are **on by default** when Fox finds collision-safe parallel work. To opt into isolated worktrees:

```toml
robin_worktrees = true
feature_worktrees = true
```

## Existing codebase (brownfield)

Install detects code without `FEATURE_LIST.md` → **RETROFIT** mode. Alfred surveys first — no greenfield F1 scaffold. Say *Alfred ready*, then describe the app or *survey this project*.

## Daily rhythm

1. Start session → ask *Alfred, what's next?*
2. `@gothamFiles/.gate/preflight.json` only in LEAN loops
3. Stay in the same chat while Fox reports PEAK/GOOD; rotate only when Fox says `fresh patrol`
4. Demo → test ACs → **I approve**

## Recovery

```
Alfred, where were we?
```

```bash
node scripts/alfred-next.mjs
node scripts/alfred-fox.mjs --doctor
```
