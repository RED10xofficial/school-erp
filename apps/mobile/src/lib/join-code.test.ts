import { describe, expect, it } from 'vitest';

import { joinCodeFrom, showJoinCode } from './join-code';

describe('F50 join code', () => {
  it('reads the QR code of a slip, also when Expo Go opened the link', () => {
    expect(joinCodeFrom('classsync://join?code=ABCDE23456')).toBe('ABCDE23456');
    expect(joinCodeFrom(' classsync://join?code=abcde-23456 ')).toBe('ABCDE23456');
    expect(joinCodeFrom('exp://192.168.1.2:8083/--/join?code=ABCDE23456')).toBe('ABCDE23456');
  });

  it('ignores every other QR code and link', () => {
    for (const other of [null, '', 'ABCDE23456', 'upi://pay?pa=x@y&code=ABCDE23456', 'classsync://join', 'classsync://join?code=ABC', 'https://example.com/rejoin?code=ABCDE23456']) {
      expect(joinCodeFrom(other), String(other)).toBeNull();
    }
  });

  it('shows the code as it is printed', () => {
    expect(showJoinCode('ABCDE23456')).toBe('ABCDE-23456');
  });
});
