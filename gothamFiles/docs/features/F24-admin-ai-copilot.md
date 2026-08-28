# F24 — Admin AI copilot (privacy-first operator)

> **Milestone M4 jackpot** — ships after F16 (shared redaction / AI NFR locked). Admin web only. Split-brain HITL architecture (Bruce 2026-08-26).

## User Story
As an **Admin**, I want a voice-and-chat AI copilot inside the admin web app that understands what I ask, proposes actions using school data, and **executes only after I approve**, so that routine work is faster without sending children's names or identifiers to any AI model and without the AI acting autonomously.

## Acceptance Criteria

### Copilot shell (chat + voice)
1. Admin sees a persistent copilot panel on admin web (chat UI); non-Admin receives 403 on copilot APIs.
2. Admin can type commands in English or Malayalam UI locale; copilot responds in the admin's active UI language where templates support it.
3. Admin can use push-to-talk voice input processed **on-device** (Transformers.js Whisper-class STT); browser cloud speech APIs (e.g. Google Web Speech) are **not** used.
4. If on-device models fail to load (no WebGPU / quota / unsupported browser), chat-only mode remains available; core admin screens are never blocked.
5. First model load shows download/progress state; models are cached locally thereafter.

### Privacy & DPDP (non-negotiable)
6. **No child name, student id, phone, or direct identifier** appears in any outbound AI model prompt (browser intent model or optional India-hosted copy provider).
7. Browser intent model receives **admin utterance text only** — not roster rows, not announcement bodies with embedded names.
8. Server resolves human references ("class 5A", "Rahul's division") via existing RBAC APIs after intent parsing; resolution happens server-side under Admin session.
9. Optional Malayalam/English **prose generation** (if enabled) uses the same redaction layer as F16; scrub fail-closed aborts the provider call.
10. Every copilot session and proposal is auditable (`audit_events`); metadata retained per NFR (90 days, no child names in logs).
11. Copilot does **not** build behavioural profiles of students; transactional proposals only.
12. Admin-facing notice documents copilot purpose, on-device vs optional cloud copy, and approval requirement (legal review before rollout).

### Human-in-the-loop (approval inbox)
13. **Every mutating action** is a **Proposal** — never executed until Admin explicitly Approves (or Edits then Approves).
14. Read-only tools (search, navigate, counts, summaries) may execute without approval but still log invoke metadata.
15. Proposal card shows: action type, human-readable preview, audience impact (e.g. recipient count, frozen skipped), and diff/summary where applicable.
16. Admin can **Reject** or **Edit** a proposal before approval; rejected proposals are logged, not executed.
17. Approved proposals execute through the **same Hono routes** as manual UI actions (no bypass SQL, no elevated tool permissions).
18. High-risk proposals (see tool tiers) require a second confirmation step in UI before execute.

### v1 tool allowlist (mutating — proposal + approve)
19. **Draft school/class/division announcement** (F10 audience rules); execute maps to F10 create on approve.
20. **Search / navigate** roster entities (students, classes, divisions, contacts) — read-only.
21. **Operational summaries** — counts only (e.g. today's absence by class, unpaid fee count, pending leave count) — read-only aggregates, no row export via copilot.

### v1 tool allowlist (explicitly blocked — proposal must not be offered)
22. Copilot **cannot** auto-execute: student create/delete, PrimaryGuardian change, consent revoke/freeze, fee payment/posting, marks publish, bulk export, role assignment, or password reset.
23. Attempts to invoke blocked tools return a safe refusal message and optional link to the manual admin screen.

### Intent & reliability
24. Browser intent model outputs **structured tool calls** (JSON schema validated server-side); malformed intent returns 422 with retry guidance.
25. Rate limiting applies per Admin session (copilot invoke).
26. Provider/model errors return safe user-facing messages; no stack traces or PII in client logs.
27. [edge case] Ambiguous audience ("announce to fifth") asks one clarifying question in chat before proposing.
28. [edge case] Concurrent approve of stale proposal returns 409; UI refreshes proposal state.

## Screens
- admin/copilot → `/admin/copilot` · Admin web · AppShell + persistent SidePanel/dock (chat + voice + proposal thread) · AC: 1–5, 24–28
- admin/copilot-inbox → `/admin/copilot/inbox` or inbox tab in copilot · Proposal queue (pending / approved / rejected) · AC: 13–18
- admin/copilot-settings → `/admin/copilot/settings` · Enable flag, optional cloud-copy toggle (if Sarvam tier shipped), model cache status · AC: 4–5, 12

## Edge Cases & Error States
- 4–5. Model load fallback; progress UX
- 9. Scrub fail-closed
- 27–28. Clarify ambiguous intent; stale proposal conflict
- [note] Weak office PC: WASM fallback slower — document minimum hardware in PLATFORM-OPS
- [note] Re-identification via aggregate counts — cap detail in summaries (class-level, not named lists via copilot)

## Security
- [x] Auth required: Y — Admin web only (`X-Client: web`)
- [x] Auth scope: Admin session + existing module RBAC per tool
- [x] Input fields at risk: admin chat/voice utterances, proposal edits
- [x] Sensitive data in response: Y — previews may show names **in UI only** after server resolution; never in model prompts
- [x] File upload involved: N (v1)
- [x] Rate limiting needed: Y — copilot invoke + proposal approve
- [x] OWASP relevance: prompt injection, IDOR, XSS (chat render sanitize)
- [x] Concurrent access risk: Y — proposal approve idempotency

## Architecture class
- Class: crud (+ optional fan-out **only** when approved proposal triggers F10 create)
- Client: Transformers.js — Whisper-tiny/small STT + Qwen2.5-0.5B-class (or successor) intent, WebGPU with WASM fallback
- Server: Hono tool router → existing module handlers; proposal store in D1; redaction shared with F16
- Optional tier: India-hosted copy generation (Sarvam-class) behind feature sub-flag; never required for v1 MVP

## Non-functional
- Copilot panel must not block admin LCP; lazy-load model bundles after AppShell paint
- Intent p95 (server-side tool route after intent): < 800 ms excluding first model download
- First model download: best-effort; target < 600 MB total cached (STT + intent q4)
- Degradation: chat-only without voice; template-only Malayalam without cloud copy tier

## Feature flag
- Required: Y
- Flag key: `ff_admin_ai_copilot`
- Default: off
- Rollout: Admin enable after legal review + staff notice approved
- Cleanup milestone: M4
- Sub-flag (optional v1.1): `ff_admin_ai_copilot_cloud_copy` — India-hosted prose; default off

## Depends
- F2 Auth, F3 RBAC (Admin-only web)
- F4 Roster (search/navigation resolution)
- F10 Admin announcements (primary mutating tool)
- F16 AI progress assistant — **shared redaction utilities, AI NFR/retention locked, legal review pattern** (build F16 before F24)

## Out of Scope (this feature)
- Teacher or LinkedContact copilot (mobile)
- Autonomous execution without approval
- Full browser LLM holding roster/context (Grok-in-tab)
- US/global cloud LLM on raw student payloads
- Chrome Web Speech / third-party STT
- Fee posting, marks publish, roster create, consent/freeze mutations via copilot (v1)
- Proactive push notifications initiated by copilot without Admin approve
- F16 parent progress Q&A (separate feature)

## Risk
- Level: high
- Reason: DPDP children's data + new AI surface + prompt injection; requires spike for tool schema, redaction parity with F16, and legal review before marketing
