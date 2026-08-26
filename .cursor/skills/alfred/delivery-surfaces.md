# Alfred — Delivery surfaces (dynamic project shape)

> **When:** discovery complete, architecture draft, F1 scaffold, **production readiness**, resume orient.
> Production readiness, NFR targets, and several Fox gates adapt to **which surfaces exist** — not a single `project.type`.

---

## Core rule

```
1. Detect delivery_surfaces[] from repo + ARCHITECTURE.md + Bruce declarations
2. Persist to project-status.yml → project.delivery_surfaces + project.surface_paths
3. Run only the checklists that match detected surfaces (no empty N/A sections)
4. Re-validate surfaces at production_readiness — repo may have gained apps since discovery
```

**Single mobile app** → `[mobile]` only. **Monorepo workspace** → union of what exists, e.g. `[web, api, mobile]`.

---

## Surface types

| Surface | Typical paths / signals |
|---------|-------------------------|
| **web** | `apps/web`, `apps/admin`, `packages/web`, Vite/Next/Nuxt config, `index.html`, browser E2E |
| **api** | `apps/api`, `services/*`, server entry (`main.ts`, `index.js`, `app.py`), OpenAPI, DB migrations, `GET /health` |
| **mobile** | `apps/mobile`, `app.json` / `app.config.*`, Expo/RN deps in nearest `package.json`, `android/`, `ios/` |
| **desktop** | Electron/Tauri/Wails main process, `src-tauri/`, desktop shell in ARCHITECTURE |
| **cli** | `bin` in `package.json`, `commander`/`yargs` CLI entry, no long-running server |
| **library** | Publishable package (`files`, `exports`), no app shell — SDK/npm module |

A surface is **in scope** when code + config exist **or** Bruce declared it in CONSTRAINTS / ARCHITECTURE (even pre-F1).

A surface is **out of scope** when listed in `OUT_OF_SCOPE.md` (e.g. *no mobile v1*) — remove from `delivery_surfaces[]`.

---

## Detection order (Fox / Alfred)

1. Read `project-status.yml → project.delivery_surfaces` if already set and `ARCHITECTURE.md` unchanged
2. Run Fox helper `detectDeliverySurfaces()` in `alfred-lib.mjs` (yaml + `project.type` + `apps/*` scan + ARCHITECTURE + OUT_OF_SCOPE)
3. Read `ARCHITECTURE.md` → Repository layout / apps tree (confirm scanner)
4. Scan workspace roots: monorepo `apps/*`, `packages/*`, or single-app root
5. Match signals in the table above (Context7 not required for detection)
6. Merge Bruce declarations from `CONSTRAINTS.md` and chat (`concerns-capture.md`)
7. If ambiguous (e.g. shared folder could be web or admin): **one** grouped question to Bruce
8. **Persist** `delivery_surfaces[]` + `surface_paths` into `project-status.yml` — do not leave detection only in orientation
9. Set `project.type` to **primary UX surface** for gate defaults (see below)

Orientation exposes `delivery_surfaces`, `delivery_surface_paths`, `delivery_surfaces_declared`, `delivery_surfaces_sources` every Fox orient.

**Receipt:** *"Delivery surfaces: web (apps/web), api (apps/api), mobile (apps/mobile)."*

**Fox gates:** empty `delivery_surfaces` with known `project.type` → CONCERN (discovery→feature_loop) / FAIL (done→post_ship). Orient auto-syncs empty yaml when `project.type` is set and detection is confident (`syncDeclaredDeliverySurfacesIfEmpty`). Declared vs repo mismatch → CONCERN from architecture; FAIL at ship when repo surfaces missing from yaml. Solstice report must include `## Surfaces audited` plus a section per declared surface (and `## Cross-surface` when 2+ surfaces).

---

## `project-status.yml` shape

```yaml
project:
  type: web-app                    # primary client UX — backward compat for gates
  delivery_surfaces: [web, api, mobile]
  surface_paths:
    web: apps/web
    api: apps/api
    mobile: apps/mobile
```

- `delivery_surfaces` — ordered list; drives Solstice audit sections and NFR § Performance subsections
- `surface_paths` — repo-relative paths; omit keys for surfaces not present
- Refresh `surface_paths` when F1 scaffold or ARCHITECTURE layout changes

---

## `project.type` vs `delivery_surfaces`

| Role | Field |
|------|-------|
| Primary UX / design / default E2E bias | `project.type` — pick the main user-facing client |
| Multi-surface audit & NFR | `delivery_surfaces[]` |

**Inference for `project.type` when multiple clients:**

| Brief / layout | `project.type` |
|----------------|----------------|
| Mobile-only | `mobile` |
| Web + API, no mobile | `web-app` |
| API-only | `api` |
| Web + mobile + API | `web-app` if web is primary admin; `mobile` if mobile-first consumer app |
| CLI tool | `cli` |
| Published SDK | `library` |

Never leave `project.type` blank. When multiple surfaces, **always** populate `delivery_surfaces[]` — do not rely on `project.type` alone for production readiness.

---

## NFR.md — per-surface performance (include only what applies)

Add subsections under `## Performance` for each detected surface. Skip subsections for surfaces not in `delivery_surfaces[]`.

```markdown
## Performance

### API (when `api` in delivery_surfaces)
- p95 latency target: < [X] ms
- Error rate under load: < 1%

### Web (when `web` in delivery_surfaces)
- LCP target: < 2.5 s
- JS bundle size limit: < [X] KB

### Mobile (when `mobile` in delivery_surfaces)
- Cold start (mid-range device): < [X] s
- Release binary size: APK/AAB < [X] MB · IPA < [X] MB (set when stack chosen)
- Crash-free sessions: > [X]%

### Desktop (when `desktop` in delivery_surfaces)
- Cold start: < [X] s
- Installer / bundle size: < [X] MB
```

Legacy single-block NFR (API p95 + LCP + JS bundle only) remains valid for web-only projects — Alfred migrates to subsections when a second surface appears.

---

## `devops_required` with surfaces

| Signal | `devops_required` |
|--------|-------------------|
| `api` or hosted `web` in `delivery_surfaces` | **true** (unless Bruce opts out) |
| `mobile` only, no backend in repo | **false** |
| `mobile` + `api` in same workspace | **true** (API hosting) — mobile store ship is separate from platform ops |
| `cli` / `library` with no deploy | **false** |

See `platform-ops.md` for full table.

---

## Cross-surface checks (when 2+ surfaces)

Run at production readiness when multiple clients share one API:

- OpenAPI / GraphQL schema ↔ client types in `packages/shared`
- Auth flow consistent (token refresh, session expiry) across web and mobile
- API versioning / min app version documented when mobile ships separately
- Error/offline UX on each client for same failure modes
- CI builds and tests **each** app package in the workspace

---

## When to refresh

| Event | Action |
|-------|--------|
| Discovery complete | Initial detect + persist |
| F1 foundation merged | Re-scan `apps/*` paths |
| Bruce adds/removes a client | Update yaml + NFR + OUT_OF_SCOPE |
| **production_readiness** start | Re-validate; report lists surfaces audited |
