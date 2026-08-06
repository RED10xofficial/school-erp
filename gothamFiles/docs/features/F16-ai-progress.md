# F16 — AI progress assistant

## User Story
As a LinkedContact, I want to invoke an AI assistant about my selected child’s progress using de-identified signals so that I get guidance without sending the child’s name to the AI provider — only after PrimaryGuardian AI consent.

## Acceptance Criteria
1. AI is available only as an explicit invoke (no proactive care cards).
2. No LinkedContact may invoke AI for a student until PrimaryGuardian has accepted a separate AI-purpose consent for that student.
3. Secondary LinkedContacts are blocked until that consent exists; after consent, any active LinkedContact may invoke (unless frozen).
4. Provider payload contains **no child name or direct identifiers**; only scrubbed/generic signals (bands, attendance summary, feedback with names removed).
5. Local UI may show the child name; that name must not appear in outbound provider requests (asserted by tests/redaction layer).
6. Freeze or AI consent revoke immediately blocks invoke.
7. [edge case] Feedback text containing the child’s name is scrubbed before send; if scrub fails, request is aborted.
8. [edge case] Invoke without active-child context returns 422.
9. [edge case] Provider error returns safe message; no partial PII leak in client logs.

## Screens
- parent/ai → `/parent/ai` · AC: 1–9
- admin/ai-consent (or parent consent screen) → AC: 2–3, 6

## Edge Cases & Error States
- 7–9. [edge case] Scrub fail-closed, missing context, provider error
- [note] Re-identification risk documented in SECURITY; retention NFR still open for provider logs
- [note] Transcript erase policy — NFR follow-up

## Security
- [x] Auth required: Y — LinkedContact mode; PrimaryGuardian for consent
- [x] Auth scope: StudentLink + AI consent
- [x] Input fields at risk: user prompts
- [x] Sensitive data in response: Y — model output about minor (minimize)
- [x] File upload involved: N
- [x] Rate limiting needed: Y — invoke
- [x] OWASP relevance: IDOR, data leakage to third party
- [x] Concurrent access risk: N

## Architecture class
- Class: crud

## Non-functional
- N/A — crud path at school scale; no realtime/fan-out write path on this feature

## Feature flag
- Required: Y
- Flag key: `ff_ai_progress`
- Default: off
- Rollout: Admin enable after consent copy approved
- Cleanup milestone: M4

## Out of Scope (this feature)
- Proactive dashboard care cards
- Teacher-facing AI drafts (unless later feature)
- Sending raw student roster to provider

## Risk
- Level: high
- Reason: DPDP children’s data + third-party AI — Spike for redaction + provider + consent UX
