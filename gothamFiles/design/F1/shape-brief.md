# F1 — Impeccable shape brief (foundation shells)

> Confirmed from DESIGN.md + PRODUCT.md + F1 PRD — Restrained product register.

## 1. Feature summary

F1 delivers empty **admin web** and **mobile** app shells plus API health — the frame every ClassSync screen will inherit. Developers and Bruce demo that EN/ML i18n and tokens load before product routes land in M1.

## 2. Primary user action

**Developer:** run monorepo locally and see branded shells with one translated string each. **No end-user action** in F1.

## 3. Design direction

- **Color strategy:** Restrained — primary teal `#0D6B5C` on cool neutral surface `#F4F7F6` (Impeccable: avoid warm cream body).
- **Scene sentence:** Admin at a school office under fluorescent light, glancing at a roster shell on a laptop; parent shell is phone in daylight — both need calm clarity, not marketing flash.
- **Anchors:** Google Classroom (task clarity), Razorpay dashboard (payment trust density), Kerala school notice board (plain language seriousness).

## 4. Scope

| Dimension | Value |
|-----------|-------|
| Fidelity | Production-ready shell (tokens wired, not placeholder gray) |
| Breadth | Admin `/` + mobile root + shared i18n sample |
| Interactivity | Static shell; no auth yet |
| Time intent | Ship-quality scaffold for F2+ |

## 5. Layout strategy

- **Admin:** centered max-width column on `surface`; top bar with ClassSync wordmark + locale toggle; empty main with one Card showing sample i18n string.
- **Mobile:** SafeAreaView, header with app name, body with single Card — no bottom tabs until F5 (comment `{/* ponytail: tabs at F5 */}`).

## 6. Key states

| State | Admin | Mobile |
|-------|-------|--------|
| Default | Branded shell + EN/ML toggle works | Branded shell + locale from device |
| Loading | Skeleton bar (optional) | ActivityIndicator token color |
| Error | N/A F1 | N/A F1 |
| Empty | Intentional — "Foundation ready" copy via i18n key | Same |

## 7. Interaction model

- Locale toggle on admin: switches `i18n.language` without reload; persists to localStorage stub (user table lands F2).
- No navigation beyond root.

## 8. Content requirements

| Key | EN | ML (stub) |
|-----|----|----|
| `app.name` | ClassSync | ClassSync |
| `foundation.ready` | Foundation ready | അടിസ്ഥാനം തയ്യാർ |

## 9. Recommended Impeccable commands (F1 build)

1. **`/impeccable audit`** — after `@theme` + shell components exist
2. **`/impeccable harden`** — i18n edge cases before demo
3. **`/impeccable polish`** — pre-demo pass

## 10. Open questions

None — proceed to F1 sub-step 1 scaffold.
