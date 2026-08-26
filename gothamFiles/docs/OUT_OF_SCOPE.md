# Out of Scope — ClassSync (for now)

> Locked from grill + full-module Tower 2026-07-16. Bruce may reopen explicitly.

## Explicitly deferred

| Item | Why |
|------|-----|
| Multi-school / SaaS tenancy | Locked out — single-school only; do not add `tenant_id` or tenancy routing |
| Live bus GPS / real-time tracking | No hardware/partner; v1 = roster + requests |
| Period-level / subject-period attendance | v1 = ClassTeacher daily only |
| Proactive AI “care cards” on dashboard | AI is on-demand invoke only |
| Extra-services in-app payment | v1 = opt-in + capacity + waitlist; pay offline/Admin |
| Per-LinkedContact scoped visibility (custody splits) | v1 = equal student-data visibility; hide other adults’ PII only |
| Soft-continue access after PrimaryGuardian revoke | Freeze until new primary + consent |
| Unified Teacher+LinkedContact home (no mode switch) | Explicit mode switch required |
| Open self-signup for parents/teachers | Admin provisions all users |

## Dropped from FEATURE_LIST

| Item | Why |
|------|-----|
| F22 Mobile liquid-glass layout redesign | Design/layout change has no API; not a product feature. Visual work belongs in design system / existing screens. Dropped 2026-08-05 (P002). |

## Not in product (unless Bruce adds later)

- Public marketing website / school website CMS
- Payroll / HR for teachers
- Full SIS replacement beyond ClassSync modules listed in FEATURE_LIST
- Government Kerala education portal integrations (unless later specified)
