import { useQuery } from '@tanstack/react-query';
import { Image, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { downloadFileMobile, type FileRef } from '../../api/files';
import { parentKeys } from '../../api/query-keys';
import { photoAddress } from '../../lib/photo-address';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { radius } from '../../theme/tokens';

const SIZE = 72;

/** F53 — the photo is only in memory, never in a file on the phone. */
export function PersonPhoto({ studentId, photo, name }: { studentId: string; photo: FileRef; name: string }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { data } = useQuery({
    queryKey: parentKeys.pickupPhoto(studentId, photo.id),
    queryFn: async () => photoAddress(photo.type, await downloadFileMobile(photo.id)),
    staleTime: Infinity,
  });
  return data ? (
    <Image source={{ uri: data }} style={styles.photo} accessibilityLabel={t('parent.pickupPeople.photoOf', { name })} />
  ) : (
    <View style={styles.photo} />
  );
}

const useStyles = createThemedStyles(({ glass }) => ({
  photo: { width: SIZE, height: SIZE, borderRadius: radius.md, backgroundColor: glass.fieldFill },
}));
