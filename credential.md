# ClassSync — Dev credentials

> Local development only. Seeded on first API start (`apps/api/src/modules/auth/user-store.ts`).
> All seed accounts share one password.

## Shared password

| Field | Value |
|-------|-------|
| Password | `CorrectHorseBattery1!` |

---

## Parent / LinkedContact (mobile app)

Use the **ClassSync mobile app** (`pnpm dev:mobile`). Web admin login rejects non-Admin accounts.

| Display name | Email (username) | Password | Notes |
|--------------|------------------|----------|-------|
| Parent | `parent@classsync.school` | `CorrectHorseBattery1!` | LinkedContact only — primary demo parent |
| Dual Role | `dual@classsync.school` | `CorrectHorseBattery1!` | Teacher + LinkedContact — pick **Parent / family view** after login |

### Login tips

- **Identifier:** email address (or phone if set on the account).
- **Client:** mobile only for parents; do not use the admin web app.
- **Dual role:** after login, choose LinkedContact mode to see the child switcher and parent dashboard.
- **Students:** link children to `parent@classsync.school` via Admin → Students / Contacts if the parent dashboard is empty on a fresh KV store.

---

## Related dev accounts (not parents)

| Role | Email | Password | Client |
|------|-------|----------|--------|
| Admin | `admin@classsync.school` | `CorrectHorseBattery1!` | Web admin |
| Teacher | `teacher@classsync.school` | `CorrectHorseBattery1!` | Mobile (Teacher mode) |

---

## API base URL (local)

| Service | URL |
|---------|-----|
| API | `http://localhost:8787` |
| Admin web | `http://localhost:5173` |
| Mobile | Expo dev server (`pnpm dev:mobile`) |

### Mobile login troubleshooting

**“Something went wrong”** almost always means the phone/emulator cannot reach the API.

1. **Start the API** — mobile alone is not enough:
   ```bash
   pnpm dev:mobile-stack
   ```
   Or in two terminals: `pnpm --filter @classsync/api dev` and `pnpm dev:mobile`.

2. **Android emulator** — app uses `http://10.0.2.2:8787` automatically.

3. **Physical device (Expo Go)** — set your Mac’s LAN IP before starting Expo:
   ```bash
   export EXPO_PUBLIC_API_URL=http://192.168.x.x:8787
   pnpm dev:mobile
   ```

4. **Wrong password** shows *Invalid email/phone or password*, not the generic message.
