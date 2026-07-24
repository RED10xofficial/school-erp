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
- Bruce supplied: *(none yet — 2026-07-16)*
- Category peers (pattern only, not copy): Google Classroom parent view (clarity), Razorpay checkout (payment trust), Kerala gov/edu portals (bilingual seriousness)

## User journey (first win)

**LinkedContact (mobile):** Login → mode (if dual-role) → **child switcher** → **dashboard** (attendance + today's summary) = first win.

**Teacher (mobile):** Login → mode → **today's class attendance** or **chat inbox** = first win.

**Admin (web):** Login → **roster overview** or **unlinked/frozen queue** = first win.

Design the **child switcher + dashboard shell** and **admin sidebar shell** before decorative marketing.

## Visual direction
- **Mood:** Professional minimal with warm neutrals — not cold corporate, not playful ed-tech
- **Theme:** Light (v1); dark admin optional post-M1
- **Density:** Spacious on mobile (44px min touch); balanced-compact on admin tables
- **Typography feel:** Humanist sans with full Malayalam coverage — IBM Plex Sans + Noto Sans Malayalam fallback
- **Corner & shape:** Subtle rounded (8px cards, 6px inputs) — approachable, not toy-like
- **Motion:** State-only (150–300ms, ease-out-quart) — overlays, drawers, menus; no page-load choreography or bounce/gamification. See `gothamFiles/docs/DESIGN_SYSTEM.md` §11.

### Mobile glass chrome (Bruce-approved 2026-07-21)

- **Scope:** `apps/mobile` shell only — **Admin web unchanged** (flat tokens, §11).
- **Glass applies to:** top app bar, bottom tab bar, child-picker sheet chrome.
- **Solid applies to:** list rows, cards, forms, DPDP banners, auth fields — no blur on scrolling content.
- **Background:** soft teal ambient wash (`MobileAmbientBackground`) so frost reads on iOS; Android uses high-opacity tint fallback (no fake blur stack).
- **Brand:** same primary teal and typography; only surface *treatment* differs on mobile.

## Anti-slop rules (project-specific)

Alfred MUST NOT use unless DESIGN.md explicitly allows:
- [ ] Purple/indigo gradient heroes or `#6366f1` default
- [ ] Inter/Roboto as unthinking default
- [ ] "Transform your school communication" / generic SaaS headlines
- [ ] Identical 3-column feature card grid on login or dashboard
- [ ] shadcn defaults unmodified on a DPDP-trust product
- [ ] Hardcoded Tailwind arbitrary values or raw palette (`bg-red-500`, `pt-[10px]`)
- [ ] Full-screen glassmorphism on mobile content (lists, fees, chat) — chrome only per § Visual direction

**Positive rules (ClassSync-specific):**
1. **Child context always visible** in LinkedContact mode — name chip or switcher persistent after first select.
2. **Consent and freeze states** use dedicated semantic tokens (`warning`, `blocked`) — never generic gray alone.
3. **Malayalam strings** must not clip or truncate in buttons — allow wrap / min-height on primary actions.

## Quality checks (before demo approval)
- [ ] Squint test: blurred UI still feels calm/trustworthy, not generic dashboard
- [ ] Word swap: copy sounds like a school notice, not a fintech ad
- [ ] Competitor test: related to classroom apps, not a clone of Stripe or Notion

## Open questions
- *(none — tone inferred from brief + grill)*
