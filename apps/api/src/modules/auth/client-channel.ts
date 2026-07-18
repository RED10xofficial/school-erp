import type { Role } from './user-store';

export type ClientChannel = 'web' | 'mobile';

export function clientChannelFromHeader(header: string | undefined): ClientChannel {
  return header?.toLowerCase() === 'mobile' ? 'mobile' : 'web';
}

/** Web admin portal: Admin role only. Mobile app: Teacher and/or LinkedContact. */
export function canLoginOnChannel(roles: Role[], channel: ClientChannel): boolean {
  if (channel === 'web') return roles.includes('Admin');
  return roles.some((role) => role === 'Teacher' || role === 'LinkedContact');
}
