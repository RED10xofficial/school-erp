# F5 — Impeccable shape brief (child switcher & dashboard shell)

> Calm/trust register · mobile-first LinkedContact entry · DESIGN_SYSTEM.md § Mobile LinkedContact.

## 1. Feature summary

F5 is the **parent mobile home**: pick which linked child you are viewing, then land on a **dashboard shell** with placeholder sections for score, attendance, timetable, and quick links. Single-child caregivers skip the picker; orphanage caregivers with many children get search when the list exceeds twelve.

## 2. Primary user action

**Select a child → see their day at a glance** (placeholders until F6/F9 wire data). The child chip in the header is the persistent context switcher.

## 3. Design direction

- **Color strategy:** Restrained teal primary on cool neutral surface — same tokens as auth (F2).
- **Scene sentence:** Caregiver on a bus in Kerala morning light, one thumb, needs to know *which child* and *anything urgent today* without hunting menus.
- **Anchors:** Google Classroom home (clarity), banking app account switcher (multi-child trust), school notice board (plain seriousness).

## 4. Scope

| Dimension | Value |
|-----------|-------|
| Fidelity | Production shell — real navigation, tokens, i18n; placeholder data OK |
| Breadth | Mobile LinkedContact only; 2 screens + tab shell |
| Interactivity | Select child, search (high N), chip re-open switcher |
| Time intent | Demo-ready shell for M1 habit loop |

## 5. Layout strategy

- **Switcher:** Vertical list of tappable rows (avatar initial + name + class/division). Search field pinned top when count > threshold.
- **Dashboard:** Single scroll column; section cards with consistent `surfaceElevated` + `radius.lg`; quick links as horizontal chip row.
- **Tabs:** Four bottom tabs — only Home active; others show “Coming soon” toast (ponytail: no dead navigation).

## 6. Key states

| State | Switcher | Dashboard |
|-------|----------|-----------|
| Default | List of active links | Sections with em-dash placeholders |
| Single child | Skipped — auto-select | Direct to tabs |
| All frozen | Empty + school office CTA | Blocked — same empty |
| Loading | Skeleton rows | Skeleton cards |
| Error | Retry banner | Retry banner |
| High N | Search + paginated list | N/A |

## 7. Interaction model

- Tap row → API set active child → navigate to Home tab.
- Tap header chip (multi-child) → bottom sheet with same list + search.
- Wrong-mode users stay on F3 guard — no parent routes until `active_mode = LinkedContact`.

## 8. Content requirements

See `screen-map.md` i18n table. Malayalam must not truncate consent/error copy (`leading-relaxed`).

## 9. Recommended Impeccable commands (F5 build)

1. **`/impeccable audit`** — after ParentStack + tab shell exist
2. **`/impeccable harden`** — empty/frozen/search edge states before demo
3. **`/impeccable critique`** — child chip + dashboard hierarchy before Bruce demo

## 10. Requirements clarity (5-bullet reflect-back)

1. **Who:** LinkedContact in mobile app, LinkedContact mode only (F3 boundary).
2. **Problem:** Multi-child caregivers need one active child context; dashboard is the daily habit anchor.
3. **Success:** One child → no picker; many → picker + search; dashboard shows four placeholder sections + quick links.
4. **Constraints:** Frozen students hidden; IDOR 403 on bad active-child; paginated list for high N; no live F6/F9 data.
5. **Out of scope:** Admin UI, AI panel, live attendance/marks, Netflix visuals.

Open questions: none.
