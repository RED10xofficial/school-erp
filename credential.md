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

### Extra dev seed (`ensureSeedDevRoster`) — password `Qwerty@1`

| Role | Email | Display name |
|------|-------|--------------|
| Teacher | `teacher2@classsync.school` | Priya Nambiar |
| Teacher | `teacher3@classsync.school` | Rajesh Kumar |
| Teacher | `teacher4@classsync.school` | Suma Menon |
| Teacher | `teacher5@classsync.school` | Anil Varma |
| Parent | `parent2@classsync.school` | Lakshmi Varma |
| Parent | `parent3@classsync.school` | Mohan Iyer |
| Parent | `parent4@classsync.school` | Beena Thomas |
| Parent | `parent5@classsync.school` | Suresh Pillai |

Parents 2–5 have secondary links to students `009`–`016`. Restart API to seed on fresh KV.

---

## API base URL (local)

| Service | URL |
|---------|-----|
| API | `http://localhost:8787` |
| Admin web | `http://localhost:5173` |
| Mobile | Expo dev server (`pnpm dev:mobile`) |

### Mobile login troubleshooting

**“Cannot reach API at http://localhost:8787”** — the app is trying to call **itself**, not your Mac. Fix depends on where Expo runs:

| Where you run the app | What to do |
|----------------------|------------|
| **Physical iPhone/Android (Expo Go)** | Required: LAN IP in `apps/mobile/.env` (see below) |
| **iOS Simulator** | API on Mac + `localhost:8787` is fine — ensure API is running |
| **Android emulator** | Auto uses `10.0.2.2:8787` — ensure API is running |

#### 1. Start the API (required)

Mobile alone is not enough. API listens on **all interfaces** in dev (`0.0.0.0:8787`):

```bash
pnpm dev:mobile-stack
```

Or two terminals: `pnpm --filter @classsync/api dev` and `pnpm dev:mobile`.

Verify from your Mac:

```bash
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:8787/v1/me
# Expect 401 (unauthorized) — means API is up
```

#### 2. Physical device — create `apps/mobile/.env`

```bash
# Mac LAN IP (Wi‑Fi). Example:
ipconfig getifaddr en0

# apps/mobile/.env
EXPO_PUBLIC_API_URL=http://192.168.220.39:8787
```

Replace with **your** IP. Then **restart Expo** (stop Metro, run `pnpm dev:mobile` again). Reload the app in Expo Go.

Verify from another machine on the same Wi‑Fi (or phone browser):

```bash
curl http://192.168.220.39:8787/v1/me
# Expect 401
```

If that fails: Mac firewall blocking port 8787, or phone not on same Wi‑Fi as the Mac.

#### 3. iOS Simulator still failing?

- Confirm API terminal shows `Ready on http://0.0.0.0:8787` (or similar).
- Restart API after pulling latest (`wrangler dev --ip 0.0.0.0`).

#### 4. Wrong password

Shows *Invalid email/phone or password*, not the generic network message.
