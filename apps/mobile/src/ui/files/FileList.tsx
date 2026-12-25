import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { FileRef } from '../../api/files';
import { clearOpenedFiles, fetchToOpen, shareFile } from '../../lib/opened-files';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { useAppTheme } from '../../theme/ThemeProvider';
import { radius, spacing, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassPressable } from '../glass/GlassPressable';
import { PhotoViewer } from './PhotoViewer';

type FileListProps = {
  files: FileRef[] | undefined;
  /** For files of a message that is still being written. */
  onRemove?: (id: string) => void;
  /** On a solid teal chat bubble. */
  inverse?: boolean;
};

const sizeLabel = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** F47 — files of a message. They load only when tapped, to save the family's data. */
export function FileList({ files, onRemove, inverse = false }: FileListProps) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { colors } = useAppTheme();
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [photo, setPhoto] = useState<{ uri: string; file: FileRef } | null>(null);
  if (!files?.length) return null;
  const color = inverse ? colors.primaryForeground : colors.primaryAccent;

  async function open(file: FileRef) {
    setBusy(file.id);
    setFailed(false);
    try {
      const uri = await fetchToOpen(file);
      if (file.type === 'application/pdf') await shareFile(uri, file);
      else setPhoto({ uri, file });
    } catch {
      setFailed(true);
    }
    setBusy(null);
  }

  return (
    <View style={styles.list}>
      {files.map((file) => {
        const kind = t(file.type === 'application/pdf' ? 'files.pdf' : 'files.photo');
        return (
          <View key={file.id} style={styles.row}>
            <GlassPressable
              onPress={() => void open(file)}
              disabled={busy != null}
              accessibilityRole="button"
              accessibilityLabel={t('files.open', { name: `${file.name}, ${kind}, ${sizeLabel(file.size)}` })}
              accessibilityState={{ busy: busy === file.id }}
              style={[styles.file, { borderColor: inverse ? colors.primaryForeground : colors.fieldBorder }]}
            >
              <View style={styles.text}>
                <Text style={[styles.name, { color }]} numberOfLines={2}>
                  {file.name}
                </Text>
                <Text style={[styles.meta, inverse && { color }]}>{`${kind} · ${sizeLabel(file.size)}`}</Text>
              </View>
              {busy === file.id ? <ActivityIndicator color={color} /> : null}
            </GlassPressable>
            {onRemove ? (
              <GlassPressable
                onPress={() => onRemove(file.id)}
                accessibilityRole="button"
                accessibilityLabel={t('files.remove', { name: file.name })}
                style={styles.remove}
              >
                <Text style={styles.removeLabel}>×</Text>
              </GlassPressable>
            ) : null}
          </View>
        );
      })}
      {failed ? (
        <Text style={[styles.error, inverse && { color }]} accessibilityLiveRegion="polite">
          {t('files.error.open')}
        </Text>
      ) : null}
      {photo ? (
        <PhotoViewer
          uri={photo.uri}
          file={photo.file}
          onClose={() => {
            setPhoto(null);
            clearOpenedFiles();
          }}
        />
      ) : null}
    </View>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  list: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  file: {
    flexShrink: 1,
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: touch.min,
    paddingHorizontal: 12,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderCurve: 'continuous',
    borderWidth: 1,
  },
  text: { flexShrink: 1, flexGrow: 1 },
  name: { fontSize: typeScale.link, fontFamily: fonts.semibold },
  meta: { fontSize: typeScale.caption, fontFamily: fonts.regular, color: colors.textMuted },
  remove: { width: touch.min, height: touch.min, alignItems: 'center', justifyContent: 'center' },
  removeLabel: { fontSize: 24, lineHeight: 28, fontFamily: fonts.regular, color: colors.textMuted },
  error: { fontSize: typeScale.link, fontFamily: fonts.regular, color: colors.errorText },
}));
