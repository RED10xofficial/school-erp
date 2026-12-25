import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import en from '../../../../../packages/i18n/src/locales/en/common.json';
import ml from '../../../../../packages/i18n/src/locales/ml/common.json';

/** Read, not imported: the screens pull in React Native. */
const read = (file: string) => readFileSync(fileURLToPath(new URL(file, import.meta.url).href), 'utf8');
const texts = { en: en as Record<string, string>, ml: ml as Record<string, string> };

describe('F47 — files (mobile)', () => {
  it('chat, homework and notices show their files', () => {
    const screens = ['chat/ChatThreadScreen', 'homework/ParentHomeworkScreen', 'announcements/ParentAnnouncementsScreen', 'announcements/OfficeNoticeCard', 'announcements/TeacherAnnounceListScreen'];
    for (const name of screens) expect(read(`../../features/${name}.tsx`), name).toContain('<FileList files=');
  });

  it('nothing can be sent while a file is being added', () => {
    expect(read('../../features/chat/ChatThreadScreen.tsx')).toMatch(/canSend =[^;]*!attachments\.adding/);
    expect(read('../../features/announcements/TeacherAnnounceComposeScreen.tsx')).toMatch(/canSend =[^;]*!attachments\.adding/);
    expect(read('../../features/homework/TeacherHomeworkFormScreen.tsx')).toContain('busy != null || attachments.adding');
  });

  it('a received photo or file does not hide the way to report it', () => {
    const other = read('../../features/chat/ChatThreadScreen.tsx').split('styles.bubbleOther]')[1]!;
    expect(other.indexOf('<FileList')).toBeLessThan(other.indexOf('offerReport(item)'));
  });

  it('leaves no copies on the phone', () => {
    const picker = read('../../lib/pick-file.ts');
    expect(picker).toContain('exif: false');
    expect(picker).toMatch(/finally {\s+discard\(asset\.uri\)/);
    expect(read('./FileList.tsx')).toMatch(/onClose={\(\) => {\s+setPhoto\(null\);\s+clearOpenedFiles\(\)/);
    expect(read('../../../App.tsx')).toContain('useEffect(clearOpenedFiles, [])');
  });

  it('a teacher who adds a photo sees which guardians have not allowed photos', () => {
    expect(read('./AttachmentsField.tsx')).toContain('consent.not_allowed.join');
    for (const text of [texts.en, texts.ml]) expect(text['files.consent.some']).toContain('{{names}}');
  });

  it('every text exists in English and Malayalam, with the same values', () => {
    const files = ['./FileList.tsx', './PhotoViewer.tsx', './useAttachments.ts', './AttachmentsField.tsx', '../../lib/pick-file.ts', '../../api/files.ts'];
    const admin = ['components/FileList.tsx', 'components/AttachmentsField.tsx', 'lib/files-api.ts'];
    const source = [...files, ...admin.map((f) => `../../../../admin/src/${f}`)].map(read).join('');
    const keys = new Set([...source.matchAll(/'((?:admin\.)?files\.[\w.]+)'/g)].map((m) => m[1]!));
    expect(keys.size).toBeGreaterThan(20);
    const values = (text: string) => (text.match(/{{\w+}}/g) ?? []).sort();
    for (const key of keys) {
      expect(texts.en[key], key).toBeTruthy();
      expect(texts.ml[key], key).toBeTruthy();
      expect(values(texts.ml[key]!), key).toEqual(values(texts.en[key]!));
    }
  });
});
