
## 2026-07-26 — add F17 appearance switcher + hill design sync
- Added F17 (M2, low): mobile light/dark theme switcher; persist preference.
- Updated DESIGN.md / DESIGN-TOKENS.md / DESIGN_SYSTEM.md for dark hill glass default.
- Admin web remains light-first.

## P001 — 2026-07-29 — pivot

**Trigger:** "Major mobile redesign to tactile/liquid-glass realism per splash sample; entire layout may change; ClassSync name (school display-name later); matches school better than dark hill; premium feel"
**Affected:** F5 (child switcher & shell), F17 (appearance), F2/F3 mobile auth/mode chrome, F6–F9/F11/F18–F21 mobile surfaces; **new F22** (mobile liquid-glass layout redesign). Admin web unchanged.
**Status at pivot:** F9.5 demo/patrol in progress; Fox Lock stale verify on F1–F5; dark hill glass was locked mobile default (2026-07-26).
**Action taken:** Mobile visual contract flipped to **light tactile / liquid-glass** (sample-driven). Updated DESIGN.md / DESIGN-TOKENS.md / DESIGN_SYSTEM.md / FEATURE_LIST (F5, F17, F22). Implementation deferred to F22 after F9 gate clears — do not fold into F9.
**Architecture change:** None (UI-only; API/domain unchanged). Brand string remains ClassSync; school-editable app name is future product/config, not F22.
**Conflicts detected:** Prior DESIGN.md anti-slop forbade light mint glass on mobile — superseded by this pivot. F17 default flips light-first; dark becomes optional remapped alternate of the new language (not old hill).
**Decision ref:** decisions[2026-07-29-mobile-liquid-glass-pivot]

## P003 — 2026-08-05 — design_sweep

**Trigger:** L3 mobile glassmorphism — splash/login/child-select/home refs + teal/cream token sheet
**Affected:** Mobile visual system (F2/F3/F5/F18 screens + shared glass kit). Admin/API unchanged. F10 paused.
**Status at pivot:** feature_loop / F10.4; design_sweep proposed → direction_lock
**Action taken:** Bruce *proceed*. Direction lock: ClassSync wordmark, cartoon splash art in, IBM Plex + Noto, 4 reference screens. `triggered_by: design_sweep`
**Architecture change:** None (UI-only).
**Conflicts detected:** Sample “ClassLink” copy rejected; mock Timetable/Homework/Fee dock not product IA.
**Decision ref:** decisions[2026-08-05-l3-glass-sweep]

## P002 — 2026-08-05 — drop

**Trigger:** "we have accidentally create a feature for design change, and developed, we dont want it it is not our current flow to create like this, as design change has no api, can you remove it from featurelist"
**Affected:** F22 Mobile liquid-glass layout redesign; dependents F5/F17/F18/F19/F21 (F22 deps removed)
**Status at pivot:** feature_loop / F22 / sub-step 3 (openapi+tests flagged; frontend incomplete); dummy `/v1/mobile/ui/f22-liquid-glass` contract
**Action taken:** F22 moved FEATURE_LIST → OUT_OF_SCOPE; removed from yaml `features[]` + M2; ROADMAP ❌; TRACEABILITY F22 rows removed. Bruce 2026-08-05: keep current mobile design as-is (code/PRD/openapi residue stays; not a product F-id).
**Architecture change:** None — design/layout is not a product F-id going forward.
**Conflicts detected:** None. Visual language in DESIGN.md may remain; it is no longer gated as F22.
**Decision ref:** decisions[2026-08-05-drop-f22-design-feature]
