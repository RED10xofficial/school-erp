# F7 — Screen map (sub-step 0)

> PRD screens → React Navigation mobile. Teacher + LinkedContact only. No Admin web. No HTML mockups.

## UX brief (Impeccable shape — inferred, Bruce *proceed*)

| Lens | Decision |
|------|----------|
| **Purpose** | Scoped messaging: one thread per Student × Subject; teachers and parents talk within TeachingAssignment / StudentLink. |
| **Audience** | SubjectTeacher (mobile, between classes); LinkedContact (mobile, active child). |
| **Success** | Find thread fast; send first message either side; freeze and assignment-end fail closed without data leaks. |
| **Visual tone** | Utility chat — restrained tokens from F5/F6; no marketing bubbles; high-contrast unread + send affordance. |
| **Anchors** | WhatsApp thread list (scan), iMessage composer (thumb reach), school notice clarity (no emoji chrome). |
| **Fidelity** | Production-ready RN at build; sub-step 0 locks routes + IA only. |

---

## Mobile — LinkedContact (`apps/mobile`)

| PRD screen | Nav name | Stack / tab | Layout | Components | Tokens / i18n | AC |
|------------|----------|-------------|--------|------------|---------------|-----|
| parent/chat | `ParentChatList` | Bottom tab **Chat** | Scroll thread list for active child | `ChatThreadRow`, `EmptyState`, `LoadingState`, `ErrorState`, `ChildSwitcherChip` | `spacing.touch`, keys `parent.chat.*` | 1, 3, 4, 7 |
| chat-thread | `ChatThread` | Stack push from list | Message list + composer | `MessageBubble`, `ComposerBar`, `Banner` (frozen / no write), `ErrorState` | `surfaceElevated`, keys `parent.chat.*` / shared `chat.*` | 2–6, 8–9 |

**Flow:** Parent tab Chat → threads for **active child** → tap → `ChatThread`. Mother + father share same thread IDs (AC 7).

---

## Mobile — Teacher (`apps/mobile`)

| PRD screen | Nav name | Stack / tab | Layout | Components | Tokens / i18n | AC |
|------------|----------|-------------|--------|------------|---------------|-----|
| teacher/chat | `TeacherChatList` | Bottom tab **Chat** (replace F6 stub) | Threads for TeachingAssignment students/subjects | `ChatThreadRow`, `EmptyState`, `LoadingState`, `ErrorState` | keys `teacher.chat.*` | 1–2, 4–5, 8 |
| chat-thread | `ChatThread` | Stack push (shared screen) | Same as parent; write gated by assignment | `MessageBubble`, `ComposerBar`, `Banner` (assignment ended) | shared `chat.*` | 2, 5, 8–9 |

**Navigation flow:**

```
TeacherTabs / ParentTabs
└── Chat tab → ChatList
    └── ChatThread (:threadId)
```

---

## API (`apps/api` — sub-step 1 OpenAPI)

| Need | Path | Notes | AC |
|------|------|-------|-----|
| List threads | `GET /v1/chat/threads` | Scoped to mode (teacher assignments / active child links) | 1, 3, 7 |
| Get / ensure thread | `GET /v1/chat/threads/{threadId}` or create-on-send | Latent until first message | 1, 4 |
| List messages | `GET /v1/chat/threads/{threadId}/messages` | Cursor pagination | 3, 5, 7 |
| Send message | `POST /v1/chat/threads/{threadId}/messages` | Rate limited; 403 frozen / no assignment | 2–6, 8–9 |

---

## Shared i18n (`packages/i18n`)

| Key | EN (stub) |
|-----|-----------|
| `parent.chat.title` | Chat |
| `teacher.chat.title` | Chat |
| `chat.empty` | No conversations yet |
| `chat.composer.placeholder` | Message |
| `chat.send` | Send |
| `chat.frozen` | Messaging unavailable — contact the school |
| `chat.noAssignment` | You can’t write in this thread |
| `chat.assignmentEnded` | Assignment ended — history is read-only |

---

## AC coverage check

| AC | Screen / surface |
|----|------------------|
| 1 | ChatList + create-on-first-send |
| 2 | ChatThread send (teacher + assignment) |
| 3 | ChatThread send/read (LinkedContact, not frozen) |
| 4 | Either side first message |
| 5 | Assignment end → write banned; history readable |
| 6 | Frozen → 403; Banner / EmptyState |
| 7 | Shared thread for multiple LinkedContacts |
| 8 | No TeachingAssignment → 403 on send |
| 9 | Mid-freeze in-flight → fail closed |

## Out of scope (F7)

- Group / class chat
- Voice / video
- File attachments (v1 text only)
- Admin web chat UI
