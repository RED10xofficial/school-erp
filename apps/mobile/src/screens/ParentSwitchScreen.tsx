import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { useTranslation } from 'react-i18next';

import type { LinkedChildSummary, LinkedChildrenPage } from '../lib/api';
import { listChildrenMobile, setActiveChildMobile } from '../lib/api';
import { getSessionToken } from '../lib/session';
import { formStyles } from '../theme/formStyles';
import { glassScrollInsets } from '../theme/glassInsets';
import { colors, glass, radius, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type ParentSwitchScreenProps = {
  searchEnabled: boolean;
  onSelected: (child: LinkedChildSummary) => void;
};

export function ParentSwitchScreen({ searchEnabled, onSelected }: ParentSwitchScreenProps) {
  const { t } = useTranslation();
  const [items, setItems] = useState<LinkedChildSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [selecting, setSelecting] = useState<string | null>(null);

  const load = useCallback(
    async (opts?: { q?: string; cursor?: string; append?: boolean }) => {
      const append = opts?.append ?? false;
      if (append) setLoadingMore(true);
      else setLoading(true);
      setError(null);
      const token = await getSessionToken();
      if (!token) {
        setError(t('parent.error.load'));
        setLoading(false);
        setLoadingMore(false);
        return;
      }
      const result = await listChildrenMobile(token, opts?.q, opts?.cursor);
      if (!result.ok) {
        setError(t('parent.error.load'));
        setLoading(false);
        setLoadingMore(false);
        return;
      }
      const page = result.body as LinkedChildrenPage;
      setItems((prev) => (append ? [...prev, ...(page.items ?? [])] : page.items ?? []));
      setNextCursor(page.next_cursor ?? null);
      setLoading(false);
      setLoadingMore(false);
    },
    [t],
  );

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSelect(child: LinkedChildSummary) {
    setSelecting(child.student_id);
    const token = await getSessionToken();
    if (!token) {
      setError(t('parent.error.load'));
      setSelecting(null);
      return;
    }
    const result = await setActiveChildMobile(token, child.student_id);
    if (!result.ok) {
      setError(t('parent.error.load'));
      setSelecting(null);
      return;
    }
    onSelected(child);
    setSelecting(null);
  }

  if (loading && items.length === 0) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
        <Text style={styles.meta}>{t('parent.switch.loading')}</Text>
      </View>
    );
  }

  if (!loading && items.length === 0) {
    return (
      <View style={styles.center}>
        {/* AC 6: all children frozen — contact school */}
        <Text style={styles.emptyTitle}>{t('parent.switch.emptyFrozen')}</Text>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      {/* AC 2/4/6/7: child switcher list with search + pagination */}
      <Text style={styles.title}>{t('parent.switch.title')}</Text>
      {searchEnabled ? (
        <TextInput
          style={styles.search}
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={() => void load({ q: query.trim() || undefined })}
          placeholder={t('parent.switch.search')}
          placeholderTextColor={colors.textMuted}
          accessibilityLabel={t('parent.switch.search')}
        />
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <FlatList
        data={items}
        keyExtractor={(item) => item.student_id}
        contentContainerStyle={[styles.list, glassScrollInsets({ tabBar: false, logout: false })]}
        onEndReached={() => {
          if (nextCursor && !loadingMore) {
            void load({ q: query.trim() || undefined, cursor: nextCursor, append: true });
          }
        }}
        onEndReachedThreshold={0.4}
        ListFooterComponent={
          loadingMore ? <ActivityIndicator color={colors.primary} style={styles.footer} /> : null
        }
        renderItem={({ item }) => (
          <Pressable
            style={styles.row}
            onPress={() => void handleSelect(item)}
            disabled={selecting != null}
            accessibilityRole="button"
          >
            <View style={styles.rowText}>
              <Text style={styles.name}>{item.display_name}</Text>
              <Text style={styles.meta}>
                {item.class_name} · {item.division_name}
              </Text>
            </View>
            {selecting === item.student_id ? (
              <ActivityIndicator color={colors.primary} />
            ) : null}
          </Pressable>
        )}
      />
    </View>
  );
}

type ChildPickerSheetProps = {
  visible: boolean;
  searchEnabled: boolean;
  onClose: () => void;
  onSelected: (child: LinkedChildSummary) => void;
};

export function ChildPickerSheet({
  visible,
  searchEnabled,
  onClose,
  onSelected,
}: ChildPickerSheetProps) {
  const { t } = useTranslation();

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={sheetStyles.backdrop}>
        <View style={sheetStyles.panel}>
          {Platform.OS === 'ios' ? (
            <BlurView intensity={glass.blurIntensity} tint="light" style={StyleSheet.absoluteFill} />
          ) : null}
          <View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              {
                backgroundColor:
                  Platform.OS === 'ios' ? glass.sheetFill : glass.chromeFillAndroid,
              },
            ]}
          />
          <View style={sheetStyles.panelInner}>
            <View style={sheetStyles.header}>
              <Text style={sheetStyles.headerTitle}>{t('parent.switch.title')}</Text>
              <Pressable onPress={onClose} accessibilityRole="button">
                <Text style={sheetStyles.close}>{t('common.close')}</Text>
              </Pressable>
            </View>
            <ParentSwitchScreen
              searchEnabled={searchEnabled}
              onSelected={(child) => {
                onSelected(child);
                onClose();
              }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, gap: spacing.md, ...glassScrollInsets({ tabBar: false, logout: false }) },
  title: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  search: {
    ...formStyles.input,
    minHeight: touch.min,
  },
  list: { gap: spacing.sm },
  footer: { paddingVertical: spacing.md },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: touch.comfort,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceElevated,
  },
  rowText: { flex: 1, gap: spacing.sm },
  name: { fontSize: typeScale.input, fontFamily: fonts.semibold, color: colors.text },
  meta: { fontSize: typeScale.link, fontFamily: fonts.regular, color: colors.textMuted },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  emptyTitle: {
    fontSize: typeScale.input,
    fontFamily: fonts.regular,
    color: colors.textMuted,
    textAlign: 'center',
    paddingHorizontal: spacing.lg,
  },
  error: { fontSize: typeScale.link, color: colors.error, textAlign: 'center' },
});

const sheetStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: colors.overlayScrim,
  },
  panel: {
    maxHeight: '80%',
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    overflow: 'hidden',
  },
  panelInner: {
    flex: 1,
    padding: spacing.md,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  headerTitle: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  close: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.primary,
    minHeight: touch.min,
    textAlignVertical: 'center',
  },
});
