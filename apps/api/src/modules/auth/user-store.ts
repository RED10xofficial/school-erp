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
  return next.split(':')[3] === expect;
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
  await ensureSeedUsers(kv);
  const byEmail = await kv.get(keyFor(identifier));
  if (byEmail) return JSON.parse(byEmail) as AuthUser;
  return null;
}

export async function findUserById(kv: KVNamespace, userId: string): Promise<AuthUser | null> {
  await ensureSeedUsers(kv);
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
  await ensureSeedUsers(kv);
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
  await putUser(kv, next);
  return next;
}
