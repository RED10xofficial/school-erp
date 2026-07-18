import { describe, expect, it } from 'vitest';
import { deepLinkRequiresModeSwitch, shouldBlockDeepLink } from './deep-link-guard';

describe('deep-link-guard', () => {
  it('F3-AC7: blocks LinkedContact deep link while in Teacher mode', () => {
    expect(shouldBlockDeepLink('Teacher', 'LinkedContact')).toBe(true);
    expect(deepLinkRequiresModeSwitch('Teacher', 'LinkedContact')).toBe(true);
  });

  it('F3-AC8: does not auto-open parent resource without mode switch', () => {
    expect(shouldBlockDeepLink('Teacher', 'LinkedContact')).toBe(true);
    expect(shouldBlockDeepLink('LinkedContact', 'LinkedContact')).toBe(false);
  });

  it('requires mode selection when active mode is unset', () => {
    expect(shouldBlockDeepLink(null, 'LinkedContact')).toBe(true);
  });
});
