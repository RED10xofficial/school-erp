# Design Brief — ClassSync

## Audience
- **Primary (mobile):** LinkedContacts — parents, guardians, orphanage caregivers checking a child's day on phone; often time-poor; English or Malayalam.
- **Secondary (web):** Teachers and Admin — desk/tablet at school; roster, attendance, fees, announcements.
- **Expertise:** Beginner to intermediate — no training manual assumed for parents.
- **Context of use:** Mobile one-handed (parent queue, bus stop); admin multi-hour sessions with dense tables.

## Tone (decision filter)

| Dimension | Value | Design implication |
|-----------|-------|-------------------|
| Industry | K–12 school communication (India) | Institutional trust, not startup flash; clarity over delight |
| Audience | Parents + school staff | Parent UI: large touch, plain language; Admin: scannable tables |
| Emotion | Calm, trustworthy, respectful | No gamification, no loud marketing; children's data feels protected |
| Primary action | See child's day → act (message, pay, apply leave) | Dashboard and child switcher are hero — not generic SaaS home |
| Trust level | High — DPDP, minors' PII, fees | Explicit consent states; freeze/blocked states visible; no dark patterns |

**One-line tone:** *Calm, trustworthy school companion — warm enough for families, precise enough for staff.*

## References
- Bruce supplied (2026-07-24 → 2026-07-26): **Netflix-style profile switcher** for LinkedContact child select — hero art, curved “hill” glass sheet, compact avatar tiles; ClassSync teal brand + **dark glass** chrome (not Netflix black marketing chrome)
- **2026-07-28:** No Figma — **source of truth** is the existing ClassSync app (React Native + admin web) and `DESIGN-TOKENS.md` / `@theme`; new work extends current patterns.
- Category peers (pattern only, not copy): Google Classroom parent view (clarity), Razorpay checkout (payment trust), Kerala gov/edu portals (bilingual seriousness)

## User journey (first win)

**LinkedContact (mobile):** Login → mode (if dual-role) → **child switcher** → **dashboard** (attendance + today's summary) = first win.

**Teacher (mobile):** Login → mode → **today's class attendance** or **chat inbox** = first win.

**Admin (web):** Login → **roster overview** or **unlinked/frozen queue** = first win.

Design the **child switcher + dashboard shell** and **admin sidebar shell** before decorative marketing.

## Visual direction

**Platform scope (do not mix):**

| Surface | App | Visual system |
|---------|-----|----------------|
| **Admin web** | `apps/admin` | Light-first, flat tokens, Tailwind `@theme`, shadcn — **§ DESIGN_SYSTEM §11** |
| **Mobile app** | `apps/mobile` | Dark hill glass default, hero + curved sheets, liquid/tactile glass — **§ below + DESIGN_SYSTEM §12** |

Recent hero/glass/tactile polish (**2026-07-28**) applies **only to the mobile app**. Admin login and all `/admin/*` screens stay on the existing light AuthLayout / AppShell — no `HillHeroTitles`, no `GlassPressable`, no `profileSheet*` tokens in admin CSS.

- **Mood:** Calm institutional trust with Kerala clay hero atmosphere on **mobile** — not cold corporate, not playful ed-tech
- **Theme (mobile):** **Dark hill glass is the default shell** (auth, child switcher, dashboard, tabs). **Light theme** is a first-class alternate via **F17** appearance switcher (persist user preference). Admin web stays **light-first** (flat tokens).
- **Density:** Spacious on mobile (44px min touch); balanced-compact on admin tables
- **Typography feel:** Humanist sans with full Malayalam coverage — IBM Plex Sans + Noto Sans Malayalam fallback
- **Corner & shape:** Subtle rounded (8px cards, 6px inputs); **mobile-only** auth/switcher hill curve (soft upward arc, not toy blobs)
- **Motion:** State-only (150–300ms, ease-out-quart) — overlays, drawers, menus; no page-load choreography or bounce/gamification. See `gothamFiles/docs/DESIGN_SYSTEM.md` §11.

### Mobile app only — dark hill glass (`apps/mobile`)

**Not used on admin web.** Bruce-approved 2026-07-21; hill theme 2026-07-26; hero polish 2026-07-28.

- **Scope:** **`apps/mobile` only** — **`apps/admin` unchanged** (flat light tokens, DESIGN_SYSTEM §11).
- **Hero:** `classsync-hero` clay art as atmospheric background (centered/cropped) + vertical **scrim** (same stops as switcher/auth).
- **Hill titles (shared):** `HillHeroTitles` — small centered **ClassSync** brand + large centered title (welcome / Sign in / Whose day?). Text shadow for AA on imagery — **no opaque title chips** on these screens. Component: `apps/mobile/src/components/HillHeroTitles.tsx`.
- **Hill sheet:** `HillCap` curve + body share **one** `profileSheetGlass` fill; sheet pins to physical bottom (no transparent safe-area strip). Geometry tokens: `hill.overlap` / `hill.cap`.
- **Auth stack:** `AuthHeroLayout` — hero band (lang + titles) + hill sheet; short forms **vertically balanced** in the sheet (not top-stuck with empty void below). Visible field labels + placeholders; inset `glass.fieldFill` / `fieldBorder`.
- **Tactile liquid glass:** `GlassSurface` / `GlassPressable` / `GlassPrimaryButton` — blur + specular, press scale/opacity (`glass.pressScale` / `pressOpacity`), light haptics on primary actions. Mobile only.
- **Glass applies to:** auth/welcome sheets, child switcher sheet, dashboard panels, top chrome, bottom dock, chips.
- **Tokens:** `profileSheet*` + `field*` + dark `glass.*` — `apps/mobile/src/theme/tokens.ts` ↔ `DESIGN-TOKENS.md` § Mobile.
- **Brand:** primary teal `#0D6B5C` for CTAs / FAB; light text on dark glass (`profileSheetText`).
- **Child switcher:** ≤2 children one row; ≤3 fill 2×2 without search; **>3** shows first three + **Search account** → browse list with search. Same hill titles + scrim as auth/welcome.
- **Dashboard / shell:** Same dark ambient + dark glass panels/dock — one vibe from welcome → login → switcher → tabs.
- **Appearance (F17):** Explicit light/dark control in More (or settings); default dark until user chooses; do not rely on OS-only unless also offering a manual switch.

## Anti-slop rules (project-specific)

Alfred MUST NOT use unless DESIGN.md explicitly allows:
- [ ] Purple/indigo gradient heroes or `#6366f1` default
- [ ] Inter/Roboto as unthinking default
- [ ] "Transform your school communication" / generic SaaS headlines
- [ ] Identical 3-column feature card grid on login or dashboard
- [ ] shadcn defaults unmodified on a DPDP-trust product
- [ ] Hardcoded Tailwind arbitrary values or raw palette (`bg-red-500`, `pt-[10px]`)
- [ ] Light mint “reference glass” wash on **mobile** after hill theme — mobile shell is dark glass unless F17 light mode
- [ ] Mismatched curve vs body opacity on **mobile** hill sheets (one fill only)
- [ ] Opaque title chips on **mobile** welcome / auth / switcher (use `HillHeroTitles` + scrim + text shadow)
- [ ] Text on **mobile** hero without scrim or text shadow (must stay AA-readable)
- [ ] Divergent hero headings across **mobile** welcome / login / child switcher (one shared pattern)
- [ ] Porting hill glass, `GlassPressable`, or `profileSheet*` tokens to **admin web**

**Positive rules (ClassSync-specific):**
1. **Child context always visible** in LinkedContact mode — name chip or switcher persistent after first select.
2. **Consent and freeze states** use dedicated semantic tokens (`warning`, `blocked`) — never generic gray alone.
3. **Malayalam strings** must not clip or truncate in buttons — allow wrap / min-height on primary actions.
4. **One appearance language on mobile** across welcome → auth → switcher → dashboard → dock (F17 light mode remaps the same semantic surfaces).
5. **Mobile hill hero titles** always via `HillHeroTitles` (`apps/mobile`) — never invent a parallel brand/title stack per screen; **admin web** keeps AuthLayout card headings.

## Quality checks (before demo approval)
- [ ] Squint test: blurred UI still feels calm/trustworthy, not generic dashboard
- [ ] Word swap: copy sounds like a school notice, not a fintech ad
- [ ] Competitor test: related to classroom apps, not a clone of Stripe or Notion

## Open questions
- *(none — tone inferred from brief + grill)*
