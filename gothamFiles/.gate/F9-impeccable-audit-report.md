# F9 — Impeccable audit (marks UI)

**Scope:** Mobile teacher/parent marks screens only.

## Tokens & slop
- TeacherMarksAssignmentsScreen, TeacherMarksRosterScreen, TeacherMarksRosterRow, TeacherMarksClassOverviewScreen, ParentMarksScreen use semantic `colors`, `spacing`, `typeScale`, `fonts`, `glass`, `GlassPanel`, `GlassPrimaryButton`.
- No raw hex in StyleSheet; no arbitrary Tailwind (RN StyleSheet stack).

## i18n
- Keys under `teacher.marks.*` and `parent.marks.*` in packages/i18n (EN + ML).

## Accessibility
- Back/publish/save/open controls have `accessibilityRole` / `accessibilityLabel` on primary actions.
- Draft/published/freeze states use banners and empty copy (not color-only).
- Roster keeps rows visible when save/publish errors (error banner only).

**Verdict:** PASS for F9 surfaces.
