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
| Emotion | Calm, trustworthy, respectful — **premium school warmth** on mobile | No gamification; children's data feels protected; mobile feels tactile and inviting |
| Primary action | See child's day → act (message, pay, apply leave) | Child switcher + home briefing are heroes — not generic SaaS home |
| Trust level | High — DPDP, minors' PII, fees | Explicit consent states; freeze/blocked states visible; no dark patterns |

**One-line tone:** *Calm, trustworthy school companion — warm enough for families, precise enough for staff; mobile feels premium liquid-glass.*

## References
- Bruce supplied (2026-07-24 → 2026-07-26): Netflix-style **interaction** for child switcher (grid + search when N>3) — **visual chrome superseded 2026-07-29**.
- Bruce supplied (2026-07-29): Splash sample — **tactile / liquid-glass realism** (frosted slab, soft 3D depth, school-warm classroom atmosphere, teal + mint + cream). Copy in sample (“ClassLink”) is **wrong** — product is **ClassSync**; school may set display name later (product/config, not F22).
- **2026-07-28:** No Figma — source of truth is ClassSync app + tokens; new work extends current patterns.
- **2026-07-29 pivot (P001):** Mobile default flips from dark hill glass → **light liquid-glass**. Admin web unchanged.
- Category peers (pattern only): Google Classroom parent view (clarity), Razorpay checkout (payment trust), Kerala gov/edu portals (bilingual seriousness)

## User journey (first win)

**LinkedContact (mobile):** Login → mode (if dual-role) → **child switcher** → **home briefing** (attendance + marks total + latest announces) = first win.

**Teacher (mobile):** Login → mode → **today's class attendance** or **chat inbox** = first win.

**Admin (web):** Login → **roster overview** or **unlinked/frozen queue** = first win.

Design **splash → auth → switcher → parent/teacher shells** in the new liquid-glass language before decorative marketing.

## Visual direction

**Platform scope (do not mix):**

| Surface | App | Visual system |
|---------|-----|----------------|
| **Admin web** | `apps/admin` | Light-first, flat tokens, Tailwind `@theme`, shadcn — **DESIGN_SYSTEM §11** (unchanged by P001) |
| **Mobile app** | `apps/mobile` | **Light tactile / liquid-glass realism** default — **§ below + DESIGN_SYSTEM §12**; F17 optional dark remap |

### Branding

- **Product name:** ClassSync (i18n `app.name`). Sample “ClassLink” / sample tagline are **not** product copy.
- **School display name:** Future config (school can rename in production) — out of F22; do not hardcode a school name into the shell.
- **Primary teal (mobile):** `#00756E` (sample) — CTAs, logo, active states. Admin web may keep `#0D6B5C` until Bruce syncs brand globally.
- **Mint / seafoam:** glass edge highlights, secondary washes — not purple, not cold navy.
- **Cream / warm neutrals:** atmospheric backgrounds (classroom/study softness) — not flat pure white void.

### Mobile app only — light liquid-glass (`apps/mobile`) — P001 / F22

**Not used on admin web.**

- **Mood:** Premium school warmth — frosted glass over soft, out-of-focus school atmosphere; tactile depth (soft shadows, specular edges); calm, not playful ed-tech cartoons as UI chrome.
- **Default appearance:** **Light liquid-glass**. Dark = F17 alternate remapped to the **same** glass language (no revival of navy hill `#1e2736` as default).
- **Splash:** Full-bleed warm atmosphere + thick rounded frosted panel; ClassSync wordmark + emblem; loading indicator; optional 3D sticker art (home/school metaphor) — assets owned under `apps/mobile` assets.
- **Shell:** Soft high-radius frosted panels/chrome/dock over ambient; blur + translucent fills (`glass.*` light tokens); tactile press (scale/opacity + light haptics).
- **Auth / welcome / mode:** Same glass language — **retire dark hill curve as the default composition**. Prefer frosted content panel over atmospheric hero (layout may change entirely under F22). Shared brand/title treatment (evolve `HillHeroTitles` → liquid-glass title stack or replace).
- **Child switcher:** Keep **behavior** (≤2 one row; ≤3 → 2×2; >3 → first three + search). Rebuild **layout** in light glass + soft tiles.
- **Parent home (F18):** Briefing cards as liquid-glass surfaces; child context always visible; deep-links to attendance / marks / announce.
- **Teacher shell:** Matching light glass chrome; tabs optimized for speed (attendance, chat, announce, more).
- **Density:** Spacious mobile (44px min touch); Malayalam wrap on CTAs.
- **Typography:** IBM Plex Sans + Noto Sans Malayalam (unchanged).
- **Motion:** State-only 150–300ms ease-out-quart; tactile press; respect Reduce Motion. Splash may use restrained presence motion (≤2–3 intentional beats) — no bounce/gamification.
- **Tokens:** Light `glass.*` + warm ambient + mobile primary `#00756E` — `apps/mobile/src/theme/tokens.ts` ↔ `DESIGN-TOKENS.md` § Mobile.
- **Scope of F22:** Entire mobile layout/shell redesign across existing screens; IA may evolve to match FEATURE_LIST (especially F18 home). **Admin/API unchanged.**

## Anti-slop rules (project-specific)

Alfred MUST NOT use unless DESIGN.md explicitly allows:
- [ ] Purple/indigo gradient heroes or `#6366f1` default
- [ ] Inter/Roboto as unthinking default
- [ ] "Transform your school communication" / generic SaaS headlines
- [ ] Identical 3-column feature card grid on login or dashboard
- [ ] shadcn defaults unmodified on a DPDP-trust product
- [ ] Hardcoded Tailwind arbitrary values or raw palette (`bg-red-500`, `pt-[10px]`)
- [ ] Reviving **dark navy hill** (`#1e2736` / Netflix-black chrome) as mobile **default** after P001
- [ ] Using sample **ClassLink** / sample tagline as product copy
- [ ] Opaque title chips that fight frosted glass readability
- [ ] Porting mobile liquid-glass / `GlassPressable` / `profileSheet*` to **admin web**
- [ ] Flat single-color mobile backgrounds with no atmosphere (sample requires soft depth)

**Positive rules (ClassSync-specific):**
1. **Child context always visible** in LinkedContact mode — name chip or switcher persistent after first select.
2. **Consent and freeze states** use dedicated semantic tokens (`warning`, `blocked`) — never generic gray alone.
3. **Malayalam strings** must not clip or truncate in buttons — allow wrap / min-height on primary actions.
4. **One appearance language on mobile** across splash → auth → switcher → dashboard → dock (F17 dark remaps the same surfaces).
5. **Shared title/brand stack** on splash/auth/switcher — one pattern; ClassSync via i18n until school display-name exists.
6. **Glass is tactile:** blur + specular + press feedback; not flat white cards with a blur filter bolted on.

## Quality checks (before demo approval)
- [ ] Squint test: still calm/trustworthy school app — premium glass, not generic fintech dark mode
- [ ] Word swap: copy sounds like a school notice, not a startup ad
- [ ] Competitor test: related to classroom/parent apps, not Stripe/Notion clones
- [ ] Brand test: first screens read as ClassSync (or school display-name), not ClassLink
- [ ] AA contrast on frosted light surfaces (teal on mint/cream; charcoal on frost)

## Open questions
- *(none locked for P001 — school display-name deferred; F17 dark remaps after light shell ships)*
