# ClassSync — Developer Experience

> pnpm monorepo · TypeScript · ESLint · Prettier · Husky

## 1. Linting

**ESLint 9** flat config — root `eslint.config.js` + package overrides.

- `@eslint/js`, `typescript-eslint`, `eslint-plugin-react-hooks` (admin/mobile)
- Run: `pnpm lint`

## 2. Formatting

**Prettier 3** — root `.prettierrc` (single quotes, trailing comma es5, printWidth 100).

- Run: `pnpm format` / `pnpm format:check`

## 3. Pre-commit hooks

**Husky 9 + lint-staged**

```bash
pnpm exec husky init   # once at F1 scaffold
```

`.lintstagedrc`: ESLint + Prettier on staged TS/TSX; `secretlint` on all staged files.

Install: `pnpm prepare` (runs husky).

Secrets hook: `npx secretlint` on commit — blocks credentials in source.

## 4. Commit conventions

**Conventional Commits 1.0.0** — enforced by Alfred auto-commit; advisory for manual commits.

Examples: `feat(f6): attendance day submit`, `fix(f14): razorpay idempotency`.

## 5. Editor config

`.editorconfig`:

```
root = true
[*]
indent_style = space
indent_size = 2
end_of_line = lf
charset = utf-8
trim_trailing_whitespace = true
insert_final_newline = true
```

## 6. IDE setup

| Tool | Recommendation |
|------|----------------|
| VS Code / Cursor | ESLint, Prettier, Tailwind CSS IntelliSense, Drizzle ORM extension |
| Wrangler | Cloudflare Workers extension for local debug |
| Expo | Expo Tools for mobile |

## 7. Package versions (target — verify via Context7 at F1 scaffold)

| Package | Target major |
|---------|--------------|
| Node | 22 LTS |
| pnpm | 9 |
| TypeScript | 5.7 |
| Hono | 4 |
| Drizzle ORM | 0.38+ |
| Wrangler | 4 |
| React | 19 |
| React Native / Expo | SDK 52+ |
| Vitest | 3 |
| i18next | 24 |
| TanStack Query | 5 |
| Tailwind CSS | **4** |
| Zod | 3 |

## 8. CSS framework (Tailwind v4)

- **Config:** CSS-first — `apps/admin/src/index.css`:

```css
@import "tailwindcss";

@theme {
  /* tokens from gothamFiles/docs/DESIGN-TOKENS.md — filled at design_system phase */
}
```

- No `tailwind.config.js` unless legacy `@config` required.
- Mobile: NativeWind v4 aligned with same token names where possible.
- **Admin UI rules:** component layers, tables, motion, and anti-patterns — `gothamFiles/docs/DESIGN_SYSTEM.md` §11.

## Verify commands

- lint: pnpm lint
- typecheck: pnpm typecheck
- test: pnpm test
- build: pnpm build

Fox `--verify` runs these from repo root after F1 scaffold adds `package.json` scripts.

## Local prerequisites

- Node 22+, pnpm 9, Wrangler CLI, Expo CLI (mobile)
- Cloudflare account with D1/KV/R2 enabled
