# F7 — Subject chat

## User Story
As a LinkedContact or SubjectTeacher, I want a chat thread per student and subject so that we can communicate within TeachingAssignment scope.

## Acceptance Criteria
1. A latent thread exists (or is created on first message) for each Student × Subject with an active TeachingAssignment.
2. Teacher with TeachingAssignment for that subject may send messages in the thread.
3. Any active LinkedContact of the student may send/read in the thread when not frozen.
4. Either side may send the first message.
5. When TeachingAssignment ends, prior teacher loses write; thread history remains readable to authorized parties; new assignee may write.
6. Frozen LinkedContacts cannot send or receive new messages; API returns 403.
7. [edge case] Mother and father both LinkedContacts share the same thread (equal visibility).
8. [edge case] Teacher without TeachingAssignment for subject receives 403 on send.
9. [edge case] Mid-freeze in-flight send fails closed (no partial deliver).

## Screens
- chat-list → Parent tab `ParentChatList` (`/parent/chat`) · Teacher tab `TeacherChatList` (`/teacher/chat`) · components: `ChatThreadRow`, `EmptyState`, `LoadingState`, `ErrorState`, `ChildSwitcherChip` (parent) · AC: 1–4, 7
- chat-thread → Stack `ChatThread` (`/chat/:threadId`) · components: `MessageBubble`, `ComposerBar`, `Banner`, `ErrorState` · AC: 2–6, 8–9
- Screen map: `gothamFiles/design/F7/screen-map.md`

## Edge Cases & Error States
- 7–9. [edge case] Multi-contact, scope, freeze fail-closed
- [note] Spam moderation — v1 teacher can ignore; mute later

## Security
- [x] Auth required: Y — Teacher or LinkedContact mode
- [x] Auth scope: TeachingAssignment or StudentLink
- [x] Input fields at risk: message body (XSS)
- [x] Sensitive data in response: Y — message content about minor
- [x] File upload involved: N (v1 text); if added later → separate AC
- [x] Rate limiting needed: Y — send endpoint
- [x] OWASP relevance: IDOR, XSS
- [x] Concurrent access risk: Y — message ordering

## Architecture class
- Class: realtime
- Peak load (this feature): ~100 concurrent; ~5 msg/s school-wide chat peak
- Write path (planned): KV chat message put (ceiling until D1)
- Read path (planned): REST thread list/messages poll (TanStack Query)
- ADR required: N — no WS/SSE/Redis; ADR-001

## Non-functional
- p95 latency target: < 400 ms send/list
- Sustained write rate: < 5 msg/s school-wide
- Fan-out ceiling: N/A (per-thread; multi-LinkedContact read of same thread)
- Degradation: 429 on send rate-limit; client retry
- Load test stub: none at school scale

## Feature flag
- Required: N

## Out of Scope (this feature)
- Group class chat
- Voice/video

## Risk
- Level: medium
