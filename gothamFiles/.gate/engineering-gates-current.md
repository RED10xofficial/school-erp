# Engineering gates (compiled)

> Fox phase slice — full spec: `.cursor/skills/alfred/engineering-gates.md`

## 5. TRACEABILITY.md (living — sub-step 2 onward)

**File:** `gothamFiles/docs/TRACEABILITY.md`

```markdown
# Traceability
| F | AC | Test | OpenAPI |
| F1 | 1. User can log in | tests/auth/login.test.ts | POST /auth/login |
```

- Create file at first feature sub-step 2; append rows per AC
- Before `demo_approved`: every AC in PRD has a row

---

## 10. OpenAPI breaking change detection (sub-step 1 — when file already exists)

**When:** `gothamFiles/openapi/fN.yaml` already exists (feature was demo_approved in a prior milestone) AND sub-step 1 is re-run for a change.

Before overwriting, Alfred diffs the existing file against the proposed change and flags:

| Breaking change | Example | Action |
|---|---|---|
| Removed endpoint | `DELETE /users/{id}` removed | Hard block — require `BREAKING_CHANGE` acknowledgment |
| Removed required field | `email` removed from request body | Hard block |
| Changed field type | `id: integer` → `id: string` | Hard block |
| Changed status code | `200` → `201` on success | WARN — may break clients |
| Renamed path | `/users` → `/accounts` | Hard block |
| Added required field (request) | New required `role` field | WARN — existing callers break |

**Alfred action on any hard block:**

```
Master Bruce, this change to fN.yaml breaks the existing contract approved in [milestone].

Breaking: [what changed]
Impact: [who breaks — frontend, third-party consumers]

Options:
1. Version the API: add /v2/ prefix, keep /v1/ unchanged
2. Make the field optional (non-breaking)
3. Proceed with breaking change — add migration note to CHANGELOG

Which shall we do?
```

Set `features[FN].openapi_breaking_change: true` in yaml + CHANGELOG entry when proceeding.

---

## 11. i18n implementation gate (when NFR.md i18n = Y)

**When:** `project.i18n: true` in `project-status.yml`.

### Architecture phase additions

Alfred adds to `ARCHITECTURE.md → Frontend`:

```markdown
## i18n
- Library: [i18next / vue-i18n / react-intl / Django i18n / native]
- Locale routing: [path prefix /en/ | query ?lang= | subdomain | accept-header]
- Translation file structure: `public/locales/{lang}/{namespace}.json`
- RTL support: [Y/N — if Y: `dir` attribute on <html>, RTL-safe CSS required]
- Default locale: [en]
- Fallback locale: [en]
- Pluralization: [library handles | custom rules for {lang}]
- Date/number format: [Intl.DateTimeFormat / dayjs-locale / none]
```

### Sub-step 4 (frontend) enforcement

Beyond "no hardcoded strings", Alfred checks:

| Rule | Detail |
|---|---|
| All user-visible strings use i18n function | `t('key')` / `_()` / `gettext()` — zero hardcoded text |
| Translation keys follow namespace convention | `common.save`, `auth.login.title` |
| RTL layout safe | No `margin-left` / `padding-left` fixed — use `margin-inline-start` |
| Pluralization rules implemented | `t('item', { count: n })` not `n === 1 ? 'item' : 'items'` |
| Date/number formatting localized | `Intl.DateTimeFormat(locale)` not `new Date().toLocaleDateString()` |
| Dynamic content (API strings) has fallback | Untranslated API text shown in default locale, not broken |

### Sub-step 4.5 review addition

```
i18n (when project.i18n: true)
- [ ] Zero hardcoded user-visible strings — all through i18n function
- [ ] RTL layout uses logical CSS properties (inline-start/end)
- [ ] Plural forms handled via library, not ternary
- [ ] Date/number formatting uses locale-aware API
```

---
