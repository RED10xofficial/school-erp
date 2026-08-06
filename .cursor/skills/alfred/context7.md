# Alfred — Context7 MCP (library documentation)

> Read before **installing**, **configuring**, or **implementing** any third-party library in the stack.
> **If Context7 MCP is available in Cursor, Alfred MUST use it** — do not rely on training data for setup steps, config file names, or API syntax.

---

## When to use

| Phase / sub-step | Use Context7 for |
|------------------|----------------|
| F1 foundation | Install commands, Vite/Wrangler config, ESLint, **Tailwind v4**, Drizzle, Hono |
| Architecture `DX_SETUP.md` | Current recommended tooling and file layout per framework |
| Backend loop (3) | ORM API, Worker bindings, middleware patterns |
| Frontend loop (4) | React, router, CSS framework, component APIs |
| Production readiness | Framework-specific deploy and security checks |
| Bruce declares a library | Verify current setup before capturing in `CONSTRAINTS.md` |

**Skip Context7** for: pure product logic, PRD text, yaml updates, Alfred internal docs — no library API involved.

---

## MCP tools (server: `plugin-context7-plugin-context7`)

1. **`resolve-library-id`** — `libraryName` + `query` (Bruce's task)
2. **`query-docs`** — `libraryId` from step 1 + specific question

**Before each call:** list/read tool schema in `mcps/plugin-context7-plugin-context7/tools/` if unsure of parameters.

### Example queries

| Stack | libraryName | query |
|-------|-------------|-------|
| Tailwind v4 + Vite | `Tailwind CSS` | `v4 Vite React install @import tailwindcss @theme design tokens` |
| Hono + Cloudflare | `Hono` | `Cloudflare Workers D1 bindings setup` |
| Drizzle + D1 | `Drizzle ORM` | `Cloudflare D1 drizzle-kit migrations` |
| React 19 | `React` | `current recommended patterns for [task]` |

Pick the library ID with **High** reputation and highest snippet/benchmark score. Prefer version-specific ID if Bruce pinned a version in `CONSTRAINTS.md`.

---

## Version policy

| Rule | Detail |
|------|--------|
| **Default** | Install **latest stable** (`yarn add package@latest` or unpinned semver) unless Bruce declared a pin in `CONSTRAINTS.md` |
| **Verify** | Install command and config shape must come from Context7 **this session** — APIs change (e.g. Tailwind v3 → v4) |
| **Record** | Note major versions used in `DX_SETUP.md` and `project-status.yml` `decisions[]` after F1 |

---

## Known drift (always verify via Context7)

| Library | Outdated assumption | Current (verify via Context7) |
|---------|---------------------|-------------------------------|
| Tailwind CSS v4 | `tailwind.config.js` required | CSS-first: `@import "tailwindcss"`; Vite: `@tailwindcss/vite`; tokens in `@theme { }` |
| Tailwind CSS v4 | `@tailwind base/components/utilities` | Single `@import "tailwindcss"` |
| Legacy v3 config in v4 | Auto-detected | Only via `@config "./tailwind.config.js"` if explicitly needed |

Alfred flags Bruce if `ARCHITECTURE.md` or `DX_SETUP.md` references outdated patterns after Context7 fetch — offers to update docs.

---

## Workflow (F1 and implementation sub-steps)

```
1. Identify libraries touched this sub-step (from CONSTRAINTS + task)
2. If Context7 MCP available:
     resolve-library-id → query-docs per library (max 3 queries per turn per Context7 limits)
3. After MCP queries, Fox stamps provenance (mandatory when package.json changes):
     node scripts/alfred-fox.mjs --stamp-context7 \
       --packages react,tailwindcss \
       --library-ids /org/react,/org/tailwind \
       --query-hash <sha256 of query strings used>
4. Implement using fetched docs — match file names and imports exactly
5. If Context7 unavailable:
     State: "Context7 MCP is not available; I will use find-skills + official docs URLs and flag version risk in notes."
     Log open question in project-status.yml notes
```

---

## Standing orders

- **Never** write `tailwind.config.js` for a greenfield Tailwind v4 project without Context7 confirming it is required.
- **Never** pin an old major version without Bruce's explicit constraint.
- **Always** query Context7 when install or config step fails — the fix may be a breaking change in latest docs.
