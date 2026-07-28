## F7 — Subject chat

**User story:** As a LinkedContact or SubjectTeacher, I want a chat thread per student and subject so that we can communicate within TeachingAssignment scope.

**Changes**
- [backend: `apps/api/src/modules/chat/` — threads ensure/list, messages send/list, scope/freeze/assignment gates, audit + feature logs]
- [frontend: Teacher/Parent Chat tabs — `ChatListScreen`, `ChatThreadScreen` in mobile shells]
- [schema: KV chat thread/message store — ponytail until D1 migration]

**ACs covered:** 1, 2, 3, 4, 5, 6, 7, 8, 9
**Security:** sessionAuth + Teacher|LinkedContact capability; IDOR scope via TeachingAssignment/StudentLink; message body length cap; send rate limit (prod); deny audited; React Text (no raw HTML XSS)
**Test evidence:** 10/10 tests pass (`apps/api/src/modules/chat/f7-chat.test.ts`)
**Breaking changes:** none
**Manual verification:**
- Mobile: login as `parent2@classsync.school` / `Qwerty@1` → Chat tab → open thread → send message
- Mobile: login as assigned teacher → Chat tab → send in scoped thread; unassigned teacher gets 403 on send
- API: frozen LinkedContact receives 403 on send and list messages
