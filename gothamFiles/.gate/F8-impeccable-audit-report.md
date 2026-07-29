# F8 — Impeccable audit (announcements UI)

**Scope:** Mobile teacher/parent announcement screens only.

## Tokens & slop
- TeacherAnnounceListScreen, TeacherAnnounceComposeScreen, ParentAnnouncementsScreen use `colors`, `spacing`, `typeScale`, `fonts`, `glassFieldStyles`, `GlassSurface`, `GlassPrimaryButton`.
- No raw hex in StyleSheet; no arbitrary Tailwind (RN StyleSheet stack).

## i18n
- Keys under `teacher.announce.*` and `parent.announce.*` in packages/i18n.

## Accessibility
- Back/compose/send controls have `accessibilityRole` / `accessibilityLabel` where primary actions exist.

**Verdict:** PASS for F8 surfaces.
