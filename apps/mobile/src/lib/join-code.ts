/** The code on a slip: ten letters and digits, printed as ABCDE-23456 (F50). */
const LINK = /^[a-z][a-z0-9+.-]*:\/\/(?:[^?#]*\/)?join\/?\?(?:[^#]*&)?code=([A-Za-z0-9-]+)/;

/** The code inside a ClassSync QR code or link, or null for any other text. */
export function joinCodeFrom(text: string | null | undefined): string | null {
  const code = text?.trim().match(LINK)?.[1]?.replace(/-/g, '').toUpperCase();
  return code?.length === 10 ? code : null;
}

export const showJoinCode = (code: string) => (code.length === 10 ? `${code.slice(0, 5)}-${code.slice(5)}` : code);
