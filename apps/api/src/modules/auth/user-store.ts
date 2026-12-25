export type Role = 'Admin' | 'Teacher' | 'LinkedContact';
export type ActiveMode = Role;

export type AuthUser = {
  id: string;
  email: string;
  phone: string | null;
  display_name: string;
  roles: Role[];
  password_hash: string;
};

const USER_PREFIX = 'user:';
const ID_PREFIX = 'user_id:';
/** F50: set once a guardian has opened the app, so the office sees who still needs a slip. */
const JOINED_PREFIX = 'user_joined:';
const SEED_PASSWORD = 'CorrectHorseBattery1!';

const SEEDS: Array<Omit<AuthUser, 'password_hash'>> = [
  {
    id: 'usr_seed_admin',
    email: 'admin@classsync.school',
    phone: null,
    display_name: 'Admin',
    roles: ['Admin'],
  },
  {
    id: 'usr_seed_teacher',
    email: 'teacher@classsync.school',
    phone: null,
    display_name: 'Teacher',
    roles: ['Teacher'],
  },
  {
    id: 'usr_seed_parent',
    email: 'parent@classsync.school',
    phone: null,
    display_name: 'Parent',
    roles: ['LinkedContact'],
  },
  {
    id: 'usr_seed_dual',
    email: 'dual@classsync.school',
    phone: null,
    display_name: 'Dual Role',
    roles: ['Teacher', 'LinkedContact'],
  },
];

async function pbkdf2Hash(password: string, saltB64: string, iterations: number): Promise<string> {
  const enc = new TextEncoder();
  const salt = Uint8Array.from(atob(saltB64), (c) => c.charCodeAt(0));
  const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    keyMaterial,
    256,
  );
  const hash = btoa(String.fromCharCode(...new Uint8Array(bits)));
  return `pbkdf2:${iterations}:${saltB64}:${hash}`;
}

const PBKDF2_ITERATIONS = 310_000;

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const saltB64 = btoa(String.fromCharCode(...salt));
  return pbkdf2Hash(password, saltB64, PBKDF2_ITERATIONS);
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split(':');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iterations = Number.parseInt(parts[1]!, 10);
  if (!Number.isFinite(iterations) || iterations < 1) return false;
  const [, , saltB64, expect] = parts;
  const next = await pbkdf2Hash(password, saltB64!, iterations);
  return timingSafeEqual(next.split(':')[3] ?? '', expect ?? '');
}

/** Constant-time string compare so hash checks do not leak how many characters matched. */
function timingSafeEqual(a: string, b: string): boolean {
  const len = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < len; i += 1) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

let dummyHash: Promise<string> | null = null;

/**
 * Runs a full password hash for an unknown account so login takes the same time
 * whether or not the email exists (no account enumeration by timing).
 */
export async function burnPasswordCheck(password: string): Promise<false> {
  dummyHash ??= hashPassword('classsync-dummy-password');
  await verifyPassword(password, await dummyHash);
  return false;
}

/** Fixed demo accounts (known password). They must never work outside the dev environment. */
export function isSeedUserId(userId: string): boolean {
  return SEEDS.some((seed) => seed.id === userId);
}

function keyFor(identifier: string): string {
  return `${USER_PREFIX}${identifier.toLowerCase()}`;
}

async function putUser(kv: KVNamespace, user: AuthUser): Promise<void> {
  await kv.put(keyFor(user.email), JSON.stringify(user));
  await kv.put(`${ID_PREFIX}${user.id}`, JSON.stringify(user));
  if (user.phone) await kv.put(keyFor(user.phone), JSON.stringify(user));
}

async function repairUserIdIndex(kv: KVNamespace, raw: string): Promise<void> {
  const user = JSON.parse(raw) as AuthUser;
  const idKey = `${ID_PREFIX}${user.id}`;
  if (!(await kv.get(idKey))) {
    await kv.put(idKey, raw);
  }
}

/**
 * Creates the demo accounts. Dev only: the caller (app middleware, dev roster seed) must check
 * ENVIRONMENT=dev first, because these accounts share one published password.
 */
export async function ensureSeedUsers(kv: KVNamespace): Promise<void> {
  for (const seed of SEEDS) {
    const existing = await kv.get(keyFor(seed.email));
    if (existing) {
      // ponytail: legacy dev KV may have email keys without user_id index
      await repairUserIdIndex(kv, existing);
      continue;
    }
    const user: AuthUser = {
      ...seed,
      password_hash: await hashPassword(SEED_PASSWORD),
    };
    await putUser(kv, user);
  }
}

/** Fixed-id dev user for roster seed — skips if email or id already exists. */
export async function ensureDevSeedUser(
  kv: KVNamespace,
  seed: Omit<AuthUser, 'password_hash'>,
  password: string,
): Promise<AuthUser> {
  await ensureSeedUsers(kv);
  const byId = await kv.get(`${ID_PREFIX}${seed.id}`);
  if (byId) {
    await repairUserIdIndex(kv, byId);
    return JSON.parse(byId) as AuthUser;
  }
  const byEmail = await kv.get(keyFor(seed.email));
  if (byEmail) {
    await repairUserIdIndex(kv, byEmail);
    return JSON.parse(byEmail) as AuthUser;
  }
  const user: AuthUser = { ...seed, password_hash: await hashPassword(password) };
  await putUser(kv, user);
  return user;
}

export async function ensureSeedUser(kv: KVNamespace): Promise<AuthUser> {
  await ensureSeedUsers(kv);
  const user = await findUserByIdentifier(kv, 'admin@classsync.school');
  if (!user) throw new Error('seed admin missing');
  return user;
}

export async function findUserByIdentifier(
  kv: KVNamespace,
  identifier: string,
): Promise<AuthUser | null> {
  const byEmail = await kv.get(keyFor(identifier));
  if (!byEmail) return null;
  const found = JSON.parse(byEmail) as AuthUser;
  // The id record is canonical (roles, password). An email/phone key that no longer
  // matches it is stale (address changed) and must not authenticate.
  const canonical = await findUserById(kv, found.id);
  if (!canonical) return found;
  const key = identifier.toLowerCase();
  if (canonical.email !== key && canonical.phone?.toLowerCase() !== key) return null;
  return canonical;
}

export async function findUserById(kv: KVNamespace, userId: string): Promise<AuthUser | null> {
  const raw = await kv.get(`${ID_PREFIX}${userId}`);
  if (!raw) return null;
  return JSON.parse(raw) as AuthUser;
}

export async function updateUserPassword(
  kv: KVNamespace,
  user: AuthUser,
  password: string,
): Promise<AuthUser> {
  const next: AuthUser = { ...user, password_hash: await hashPassword(password) };
  await putUser(kv, next);
  return next;
}

export const hasJoined = async (kv: KVNamespace, userId: string) =>
  (await kv.get(`${JOINED_PREFIX}${userId}`)) != null;

export async function markJoined(kv: KVNamespace, userId: string): Promise<void> {
  if (!(await hasJoined(kv, userId))) await kv.put(`${JOINED_PREFIX}${userId}`, '1');
}

export function requiresModeSelection(roles: Role[]): boolean {
  return roles.includes('Teacher') && roles.includes('LinkedContact');
}

export function resolveInitialMode(roles: Role[]): ActiveMode | null {
  if (requiresModeSelection(roles)) return null;
  if (roles.includes('Admin')) return 'Admin';
  if (roles.includes('Teacher')) return 'Teacher';
  if (roles.includes('LinkedContact')) return 'LinkedContact';
  return null;
}

export function toMeUser(
  user: AuthUser,
  activeMode: ActiveMode | null,
  activeStudentId: string | null = null,
) {
  return {
    id: user.id,
    display_name: user.display_name,
    roles: user.roles,
    email: user.email,
    active_mode: activeMode,
    ...(activeMode === 'LinkedContact' && activeStudentId
      ? { active_student_id: activeStudentId }
      : activeMode === 'LinkedContact'
        ? { active_student_id: null }
        : {}),
    ...(user.phone ? { phone: user.phone } : {}),
  };
}

export async function createAuthUser(
  kv: KVNamespace,
  input: {
    email: string;
    display_name: string;
    password: string;
    roles: Role[];
    phone?: string | null;
  },
): Promise<AuthUser> {
  const email = input.email.trim().toLowerCase();
  if (await findUserByIdentifier(kv, email)) {
    throw new Error('USER_EXISTS');
  }
  const user: AuthUser = {
    id: `usr_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
    email,
    phone: input.phone ?? null,
    display_name: input.display_name.trim(),
    roles: input.roles,
    password_hash: await hashPassword(input.password),
  };
  await putUser(kv, user);
  return user;
}

export async function updateAuthUserProfile(
  kv: KVNamespace,
  userId: string,
  patch: { display_name?: string; email?: string; phone?: string | null },
): Promise<AuthUser | null> {
  const user = await findUserById(kv, userId);
  if (!user) return null;
  const next: AuthUser = {
    ...user,
    ...(patch.display_name !== undefined ? { display_name: patch.display_name.trim() } : {}),
    ...(patch.email !== undefined ? { email: patch.email.trim().toLowerCase() } : {}),
    ...(patch.phone !== undefined ? { phone: patch.phone } : {}),
  };
  if (next.email !== user.email && (await kv.get(keyFor(next.email)))) {
    throw new Error('USER_EXISTS');
  }
  await putUser(kv, next);
  // Retire old sign-in keys so a changed email/phone can no longer log in.
  if (next.email !== user.email) await kv.delete(keyFor(user.email));
  if (user.phone && next.phone !== user.phone) await kv.delete(keyFor(user.phone));
  return next;
}

/**
 * Takes one role away from a user (staff exit, parent removed). A user left with no roles
 * cannot sign in and every authenticated route rejects them on the next request.
 */
export async function removeUserRole(
  kv: KVNamespace,
  userId: string,
  role: Role,
): Promise<AuthUser | null> {
  const user = await findUserById(kv, userId);
  if (!user) return null;
  if (!user.roles.includes(role)) return user;
  const next: AuthUser = { ...user, roles: user.roles.filter((r) => r !== role) };
  await putUser(kv, next);
  return next;
}

/** F31 — deletes an account and its sign-in keys. A key that now belongs to someone else is left. */
export async function deleteAuthUser(kv: KVNamespace, userId: string): Promise<void> {
  const user = await findUserById(kv, userId);
  if (!user) return;
  for (const identifier of [user.email, user.phone]) {
    const raw = identifier ? await kv.get(keyFor(identifier)) : null;
    if (raw && (JSON.parse(raw) as AuthUser).id === userId) await kv.delete(keyFor(identifier!));
  }
  await kv.delete(`${ID_PREFIX}${userId}`);
  await kv.delete(`${JOINED_PREFIX}${userId}`);
}
