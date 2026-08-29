### Image analysis — parent dashboard

**Triage:** app-ui
**Fidelity:** High
**Layout family:** dashboard · tab-bar parent shell
**Hierarchy:** greeting + stat row · chart grid · rank/activities · announcements · quick nav
**Density:** balanced
**Visible text:** Good morning, Amal · Malayalam tagline · Marks/Attendance/Study Hours · Subject Performance · Recent Tests · Rank · Extra-Curricular · Teachers' Announcements · Timetable/Homework/Fee
**Typography:** semibold display greeting · caption stat labels · glass card titles
**Spacing rhythm:** md section gaps · sm stat/chart grid gaps
**Components:** GlassPanel stat cards · SVG line/bar charts · announcement list · pill quick nav
**Color logic:** primaryBrand text · primaryAccent charts/icons · glass panel surfaces
**Embedded assets:** Kerala backwater ambient (existing MobileAmbientBackground)
**Motion hint:** static
**DESIGN_SYSTEM map:** GlassPanel · GlassPressable · tokens from apps/mobile/src/theme/tokens.ts

**Assumptions:** ClassSync branding (not ClassLink). Student name in greeting. Study hours, rank, extracurricular await dedicated APIs — placeholders until shipped.
