/** Bytes as an address that an image can show, without writing a file. */
export function photoAddress(type: string, bytes: Uint8Array): string {
  let text = '';
  // In parts: too many arguments in one call would fail.
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return `data:${type};base64,${btoa(text)}`;
}
