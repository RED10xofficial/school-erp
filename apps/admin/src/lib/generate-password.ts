const CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*+-=';

/** Cryptographically random password for one-time display before server-side PBKDF2 hashing. */
export function generateSecurePassword(length = 16): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (byte) => CHARSET[byte % CHARSET.length]).join('');
}
