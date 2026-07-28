# Alfred — commit convention (Conventional Commits 1.0.0)

> Spec: [Conventional Commits v1.0.0](https://www.conventionalcommits.org/en/v1.0.0/)  
> Fox enforces on **auto-commit per task** (`Fox --tasks --pass Tn`) and **feature commit gate** (`Fox --feature-commit`).

---

## Message structure (required)

```
<type>[optional scope]: <description>

[optional body]

[optional footer(s)]
```

- **type** — noun: `feat`, `fix`, `test`, `docs`, `refactor`, `perf`, `build`, `ci`, `chore`, `revert`, …
- **scope** — optional; Alfred uses lowercase feature id: `feat(f2): …`
- **description** — **imperative mood, all lowercase** immediately after `: ` (max 72 chars) — e.g. `add user table`, not `added user table`
- **body** — optional; blank line after description
- **footer** — optional; `Token: value` or `Token #value` (e.g. `Refs: F2/T1`)

### Strict Alfred rules

| Rule | Example |
|------|---------|
| Imperative mood (present tense) | `add login routes` · `scaffold project foundation` · `add user table` |
| All lowercase in description | `feat(f2): add refresh token rotation` |
| One logical feature per commit (feature gate) | `build(f1): scaffold monorepo foundation` |
| Split task commits by type when possible | `test(f2): add auth integration tests` |

### Breaking changes

- Append `!` after type/scope: `feat(api)!: remove legacy token endpoint`, **or**
- Footer: `BREAKING CHANGE: description`

Alfred does **not** infer breaking changes — Bruce marks those manually.

---

## Alfred type mapping

### Per-task auto-commit (`Fox --tasks --pass Tn`)

| Situation | type |
|-----------|------|
| Wave sub-step 2 (TDD red) | `test` |
| Wave sub-step 3 / 4 (impl) | `feat` |
| `bat-signal` / `nano` fix | `fix` |
| Other | `chore` |

### Feature commit gate (`Fox --feature-commit`)

| Feature type | type | Example |
|--------------|------|---------|
| `type: foundation` (F1) | `build` | `build(f1): scaffold project foundation` |
| Product feature | `feat` | `feat(f2): add user authentication` |

**Scope:** lowercase feature id (`f1`, `f2`).

**Example (feature gate):**

```
feat(f2): add user authentication

Feature: F2
Title: User authentication
Alfred: feature commit gate

Refs: F2
```

---

## Feature commit gate (mandatory between features)

After Bruce says *I approve* at demo (sub-step 5), Alfred **must not** advance to the next feature until git commit completes.

### Alfred prompts Bruce (Alfred tone)

When `demo_approved: true` and `git_committed: false`:

> *Master Bruce — {FN} is approved and the cave is in order. Before we open {FN+1}, shall we commit this work to git? I shall sync ROADMAP.md and CHANGELOG.md, prepare a conventional commit message, and commit on your word.*

Receipt ends with: *Awaiting your commit approval, Master Bruce.*

### When Bruce approves commit

Bruce says: *commit* · *I approve* · *proceed with commit* · *yes, commit*

Alfred executes **in order**:

1. **ROADMAP.md** — move `{FN}` to ✅ Completed; refresh *Last updated*
2. **CHANGELOG.md** — add entry under `## [Unreleased]` (Keep a Changelog format):
   `- [F-id] [Feature name] — [one line]`
3. **Fox** — `node scripts/alfred-fox.mjs --feature-commit --feature FN`
4. **yaml** — set `features[FN].git_committed: true`
5. **Advance** — set `current_feature` to next pending feature; move it to 🚧 In Progress in ROADMAP

Fox blocks `--feature-commit` if ROADMAP or CHANGELOG are not synced.

---

## When Fox commits (auto per task)

1. Bruce standing order or `custom.toml → auto_commit = true` (default **on**)
2. Alfred completes wave task → `node scripts/alfred-fox.mjs --tasks --pass Tn`
3. Fox stages safe paths only (no `.env`, no `gothamFiles/.gate/`, no secrets)
4. Pre-commit hook runs (Gatekeeper) — commit aborts if hook fails
5. Receipt may cite: `commit: feat(f2): add login route (abc1234)`

**Disable task auto-commit:** `auto_commit = false` in `gothamFiles/.alfred/custom.toml`  
(Feature commit gate is **never** skipped between features.)

---

## Bruce manual commits

Follow the same convention — imperative mood, all lowercase description, Conventional Commits types. Prefer one logical change per commit; split `feat` vs `fix` vs `test` when possible.
