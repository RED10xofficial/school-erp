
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
