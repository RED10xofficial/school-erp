# ClassSync

Teacher–parent communication for a single Kerala school — mobile for day-to-day teaching and family updates, web for school administration. Built for **English + Malayalam** and **Indian DPDP** privacy requirements.

[![CI](https://github.com/RED10xofficial/school-erp/actions/workflows/ci.yml/badge.svg)](https://github.com/RED10xofficial/school-erp/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-blue?logo=typescript&logoColor=white)
![pnpm](https://img.shields.io/badge/pnpm-9.15-F69220?logo=pnpm&logoColor=white)
![License](https://img.shields.io/badge/license-Private-red)

## Overview

**ClassSync** connects school staff and **LinkedContacts** (parents, guardians, caregivers) around each student: attendance, class chat, homework, fees, leave, announcements, and more. One school per deployment — not a multi-school SaaS product.

| Surface | Who | Role |
|--------|-----|------|
| **Mobile** (Expo) | Teachers, LinkedContacts | Attendance, chat, child dashboard, mode switch for dual-role users |
| **Admin web** (Vite) | School admin | Roster, links, fees ledger, publishing, bus approvals |
| **API** (Workers) | All clients | Hono REST under `/v1`, session auth, RBAC |

Product constraints and domain language live in [`gothamFiles/docs/CONSTRAINTS.md`](gothamFiles/docs/CONSTRAINTS.md). Architecture and env vars: [`gothamFiles/docs/ARCHITECTURE.md`](gothamFiles/docs/ARCHITECTURE.md).

## Tech stack

| Layer | Technologies |
|-------|----------------|
| **Monorepo** | pnpm workspaces |
| **API** | [Hono](https://hono.dev), [Cloudflare Workers](https://workers.cloudflare.com), [Wrangler](https://developers.cloudflare.com/workers/wrangler/), [Zod](https://zod.dev), [Vitest](https://vitest.dev) |
| **Data** | [Cloudflare D1](https://developers.cloudflare.com/d1/), KV, R2 · [Drizzle ORM](https://orm.drizzle.team) (`packages/db`) |
| **Admin web** | React 19, [Vite](https://vite.dev), [Tailwind CSS v4](https://tailwindcss.com), [Radix UI](https://www.radix-ui.com), React Router 7, Lucide |
| **Mobile** | [Expo](https://expo.dev) 54, React Native 0.81, React 19, expo-blur, react-native-svg, IBM Plex Mono |
| **Shared** | `packages/i18n` (EN / ML), `packages/shared` (types & validation) |
| **Tooling** | ESLint 9, Prettier, Husky, TypeScript 5.7 |

## Repository layout

```
school-erp/
├── apps/
│   ├── api/          # @classsync/api — Hono on Workers
│   ├── admin/        # @classsync/admin — React admin UI
│   └── mobile/       # @classsync/mobile — Expo app
├── packages/
│   ├── db/           # Drizzle schema & migrations
│   ├── i18n/         # Locale JSON (en, ml)
│   └── shared/       # Shared types & constants
├── gothamFiles/      # Specs, docs, gate artifacts
└── tests/            # Load / integration tests
```

## Prerequisites

- **Node.js** 22+ (matches CI)
- **pnpm** 9.x (`corepack enable` recommended)
- **Cloudflare account** for API deploy and D1 (local dev uses Wrangler)
- **Expo Go** or a dev build for mobile

## Getting started

1. **Clone and install**

   ```bash
   git clone https://github.com/RED10xofficial/school-erp.git
   cd school-erp
   pnpm install
   ```

2. **Environment**

   Copy root [`.env.example`](.env.example) to `.env.local` and set dev secrets (`SESSION_SECRET`, `PASSWORD_PEPPER`, etc.).  
   For mobile, copy [`apps/mobile/.env.example`](apps/mobile/.env.example) to `apps/mobile/.env` and set `EXPO_PUBLIC_API_URL` (use your machine’s LAN IP on a physical device).

3. **Run**

   ```bash
   # API + admin web
   pnpm dev

   # Mobile only
   pnpm dev:mobile

   # API + mobile together
   pnpm dev:mobile-stack
   ```

   Default API: `http://localhost:8787` · Admin Vite dev server: see terminal output.

## Scripts

| Command | Description |
|---------|-------------|
| `pnpm dev` | API + admin in parallel |
| `pnpm dev:mobile` | Expo dev server |
| `pnpm dev:mobile-stack` | API + mobile |
| `pnpm lint` | ESLint across packages |
| `pnpm typecheck` | TypeScript check |
| `pnpm test` | Vitest (all workspaces) |
| `pnpm build` | Production builds |
| `pnpm format` | Prettier write |

## Compliance & privacy

ClassSync treats student and family data under the **Digital Personal Data Protection Act (India)**. Primary-guardian consent, frozen access when consent lapses, and scoped teacher visibility are product rules — not optional add-ons. See CONSTRAINTS and module notes in `gothamFiles/docs/`.

## Contributing

This repository is **private**. Internal contributors: use feature specs under `gothamFiles/specs/`, keep PRs small, and ensure `pnpm lint`, `pnpm typecheck`, and `pnpm test` pass (same as CI on `main`).

---

**ClassSync** · school ERP monorepo (`classsync` on npm package names)
