# Non-Functional Requirements — ClassSync

> Inferred from brief + grill where Bruce did not specify. Open items marked *(open)*.

## Scale
- Target prod users (12 months): ~500–2 000 (one Kerala school: staff + LinkedContacts) *(inferred)*
- Peak concurrent sessions: ~100 *(inferred)*
- Data volume estimate: academic year of attendance, chat, marks, fees for ≤2 000 students *(inferred)*

## Commercial
- Model: B2B school license — per-student remittance to ClassSync **₹100–₹500 / student** (school-set within band)
- Parent school-fee payments (product F14) ≠ ClassSync license remittance
- F14 gateway: **Razorpay**; license remittance: offline invoice/NEFT

## Performance
- API p95 latency target: < 400 ms (Cloudflare Worker edge)
- Page LCP target: < 2.5 s (admin web)
- Mobile cold start: best-effort; avoid blocking on AI

## Availability
- Uptime target: 99.5% (best-effort single-school)
- Recovery point objective (data loss tolerance): **24 hours** — D1 daily export to R2; manual restore runbook in CICD.md
- Recovery time objective (downtime tolerance): **4 hours** — Worker rollback + D1 restore from last export

## Security
- Authentication: session / token auth for Admin, Teacher, LinkedContact (build in F2)
- Data at rest encrypted: Y (Cloudflare platform defaults + app-level secrets)
- PII collected: Y — student demographics, LinkedContact contacts, attendance, marks, fees, chat, leave, bus enrolment, AI prompts (de-identified outbound)
- Compliance: **Indian DPDP — Y (strict)** · GDPR N · HIPAA N · SOC2 N
- Children’s data: PrimaryGuardian consent; freeze on revoke; AI separate purpose consent; no child names/direct IDs to AI provider
- Audit: consent accept/revoke, attendance corrections, fee payments, marks publish, role/mode switches

## Accessibility
- WCAG level: AA (public-facing parent mobile + admin web)

## Internationalisation
- Multi-language support: **Y** — required at launch (selling point with DPDP)
- Languages: **English**, **Malayalam**
- RTL required: N
- i18n approach: **i18next + react-i18next**; shared keys in `packages/i18n`; user `preferred_locale` persisted; both locales ship in M1 UI

## Data retention
- Application audit logs (`audit_events`, consent records): **7 years** (school compliance archive)
- AI invoke metadata (no child names): **90 days** local; provider logs **not retained** beyond vendor default — contract review before M4
- Chat messages: active academic year + **1 year** archive; purge job documented at F7
- Session tokens: expire per F2; KV TTL **30 days** max

## Architecture Pattern
- Chosen: Modular monolith on Cloudflare Workers (Hono) + D1/KV/R2
- Rationale: single-school, one deployable API, clear domain modules (roster, attendance, chat, fees, …) without multi-tenant mesh
- Confirmed: stack declared in CONSTRAINTS.md; pattern locked in ADR-001
