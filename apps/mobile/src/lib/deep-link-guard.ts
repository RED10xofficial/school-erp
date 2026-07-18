import type { ActiveMode } from './api';

/** ponytail: push/deep-link routing uses this until F5+ navigation exists */
export type DeepLinkTarget = 'Teacher' | 'LinkedContact';

export function shouldBlockDeepLink(
  activeMode: ActiveMode | null | undefined,
  target: DeepLinkTarget,
): boolean {
  if (activeMode == null) return true;
  return activeMode !== target;
}

export function deepLinkRequiresModeSwitch(
  activeMode: ActiveMode | null | undefined,
  target: DeepLinkTarget,
): boolean {
  return shouldBlockDeepLink(activeMode, target);
}
