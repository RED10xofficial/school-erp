# F20 — Exam catalog & marks compare

## User Story
As an Admin, I want to define named exams for the school year so teachers publish marks against them. As a LinkedContact, I want to see my child's marks per exam and compare across subjects and exams.

## Acceptance Criteria
1. Admin creates/orders school-year defined exams (name, order).
2. Subject teacher publishes marks against a defined exam (structured) or ad-hoc (exam_id null).
3. LinkedContact views marks per defined exam in a modal with subject breakdown.
4. LinkedContact compares up to 3 exams side-by-side per subject.
5. Ad-hoc marks publish auto-posts a Marks-typed announce (visible in F21).

## Screens
- admin/exam-catalog → CRUD named exams · AC: 1
- mobile/teacher-marks-publish → defined + ad-hoc · AC: 2
- mobile/parent-marks-modal → exam detail + compare · AC: 3–4

## Edge Cases & Error States
- [edge case] No defined exams yet → teacher can only publish ad-hoc
- [edge case] Student has no marks for an exam → show "Not published" in compare

## Security
- [x] Auth required: Y — Admin (catalog); Teacher (publish via TeachingAssignment); LinkedContact (read own child)

## Architecture class
- Class: fan-out
- Peak load (this feature): marks publish bursts on results day (~200 concurrent reads)
- Write path (planned): defined-exam CRUD + marks publish; ad-hoc auto Marks announce record
- Read path (planned): REST exam/marks + F21 inbox poll
- ADR required: N — announce write is a single record; ADR-001

## Non-functional
- p95 latency target: < 400 ms publish/read
- Sustained write rate: teacher publish bursts, not continuous msg/s
- Fan-out ceiling: LinkedContacts of students in the published subject/class
- Degradation: unpublished drafts invisible; frozen contacts excluded from announce
- Load test stub: none at school scale

## Feature flag
- Required: N

## Out of Scope (this feature)
- Grade/rank computation
- Report card PDF export

## Risk
- Level: high

## Dependencies
- F4, F9
