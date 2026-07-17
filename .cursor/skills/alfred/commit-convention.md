# Alfred — commit convention (Conventional Commits 1.0.0)

> Spec: [Conventional Commits v1.0.0](https://www.conventionalcommits.org/en/v1.0.0/)  
> Fox enforces on **auto-commit per task** (`Fox --tasks --pass Tn`).

---

## Message structure (required)

```
<type>[optional scope]: <description>

[optional body]

[optional footer(s)]
```

- **type** — noun: `feat`, `fix`, `test`, `docs`, `refactor`, `perf`, `build`, `ci`, `chore`, `revert`, …
- **scope** — optional; Alfred uses feature id: `feat(f2): …`
- **description** — imperative summary immediately after `: ` (max 72 chars)
- **body** — optional; blank line after description
- **footer** — optional; `Token: value` or `Token #value` (e.g. `Refs: F2/T1`)

### Breaking changes

- Append `!` after type/scope: `feat(api)!: …`, **or**
- Footer: `BREAKING CHANGE: description`

Alfred auto-commit does **not** infer breaking changes — Bruce marks those manually.

---

## Alfred type mapping (auto-commit)

| Situation | type |
|-----------|------|
| Wave sub-step 2 (TDD red) | `test` |
| Wave sub-step 3 / 4 (impl) | `feat` |
| `bat-signal` / `nano` fix | `fix` |
| Other | `chore` |

**Scope:** lowercase feature id (`f2`, `f3`).

**Example:**

```
feat(f2): add refresh token rotation

Task: T3
Feature: F2
Alfred: auto-commit per task

Refs: F2/T3
```

---

## When Fox commits

1. Bruce standing order or `custom.toml → auto_commit = true` (default **on**)
2. Alfred completes wave task → `node scripts/alfred-fox.mjs --tasks --pass Tn`
3. Fox stages safe paths only (no `.env`, no `gothamFiles/.gate/`, no secrets)
4. Pre-commit hook runs (Gatekeeper) — commit aborts if hook fails
5. Receipt may cite: `commit: feat(f2): … (abc1234)`

**Disable:** `auto_commit = false` in `gothamFiles/.alfred/custom.toml`

---

## Bruce manual commits

Follow the same convention. Prefer one logical change per commit; split `feat` vs `fix` vs `test` when possible.
