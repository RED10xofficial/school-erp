import { Image, Modal, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import type { FileRef } from '../../api/files';
import { shareFile } from '../../lib/opened-files';
import { spacing, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassPressable } from '../glass/GlassPressable';

/** F47 — one photo on the whole screen; two fingers enlarge it on iPhone. */
export function PhotoViewer({ uri, file, onClose }: { uri: string; file: FileRef; onClose: () => void }) {
  const { t } = useTranslation();
  const { width, height } = useWindowDimensions();
  const action = (label: string, onPress: () => void) => (
    <GlassPressable onPress={onPress} accessibilityRole="button" style={styles.action}>
      <Text style={styles.label}>{label}</Text>
    </GlassPressable>
  );
  return (
    <Modal visible animationType="fade" onRequestClose={onClose}>
      <SafeAreaProvider>
        <SafeAreaView style={styles.root}>
          <View style={styles.bar}>
            {action(t('common.close'), onClose)}
            {action(t('files.share'), () => void shareFile(uri, file).catch(() => undefined))}
          </View>
          <ScrollView maximumZoomScale={4} centerContent contentContainerStyle={styles.content}>
            <Image
              source={{ uri }}
              resizeMode="contain"
              accessibilityLabel={file.name}
              style={{ width, height: height * 0.8 }}
            />
          </ScrollView>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

/** Black in both themes, as photos are easiest to see on it. */
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  bar: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: spacing.md },
  action: { minHeight: touch.min, minWidth: touch.min, justifyContent: 'center' },
  label: { fontSize: typeScale.input, fontFamily: fonts.semibold, color: '#fff' },
  content: { flexGrow: 1, justifyContent: 'center' },
});
