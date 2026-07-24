# F7 — Subject chat — Execution packet

> Compact anchor for LEAN loops. PRD: `F7-subject-chat.md`. Screen map: `gothamFiles/design/F7/screen-map.md`.

## Mission

Mobile chat: one thread per Student × Subject under TeachingAssignment — SubjectTeacher and active LinkedContacts send/read text; freeze and assignment-end fail closed.

## Done when

- [AC 1] Latent thread exists or is created on first message for each Student × Subject with an active TeachingAssignment.
- [AC 2] Teacher with TeachingAssignment for that subject may send messages in the thread.
- [AC 3] Any active LinkedContact of the student may send/read when not frozen.
- [AC 4] Either side may send the first message.
- [AC 5] When TeachingAssignment ends, prior teacher loses write; history remains readable to authorized parties; new assignee may write.
- [AC 6] Frozen LinkedContacts cannot send or receive new messages; API returns 403.
- [AC 7] Mother and father both LinkedContacts share the same thread (equal visibility).
- [AC 8] Teacher without TeachingAssignment for subject receives 403 on send.
- [AC 9] Mid-freeze in-flight send fails closed (no partial deliver).

## Deliverables

| Layer | Path |
|-------|------|
| OpenAPI | `gothamFiles/openapi/f7.yaml` |
| Backend | `apps/api/src/modules/chat/` (threads, messages, scope, freeze, rate limit) |
| DB | Drizzle — `chat_thread`, `chat_message` (or equivalent) |
| Mobile teacher | `TeacherShell` Chat tab → `TeacherChatList` + shared `ChatThread` |
| Mobile parent | `ParentShell` Chat tab → `ParentChatList` + shared `ChatThread` |
| i18n | `packages/i18n` — `parent.chat.*`, `teacher.chat.*`, `chat.*` |
| Tests | `apps/api/src/modules/chat/f7-chat.test.ts` |

## Security touch

Teacher or LinkedContact mode; TeachingAssignment / StudentLink scope; XSS on message body; IDOR on thread/message; rate limit send; freeze fail-closed; assignment-end write ban.

## STOP WHEN

All AC tests green, OpenAPI routes implemented, teacher + parent chat tabs wired, Fox `--verify` PASS, Bruce demo *I approve*.

## DO NOT

- Group / class chat
- Voice / video / file attachments
- Admin web chat UI
- Spam moderation beyond ignore (mute later)
- Netflix-style visual redesign
