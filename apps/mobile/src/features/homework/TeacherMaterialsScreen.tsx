import { useState } from 'react';
import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';

import { listMaterialsMobile, removeMaterialMobile, type HomeworkClass, type Material } from '../../api/homework';
import { callAuthed } from '../../api/http';
import { queryClient } from '../../api/query-client';
import { teacherKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import { GlassButton } from '../../ui/glass/GlassButton';
import { HomeworkTabIcon } from '../../ui/icons/TabIcons';
import { AsyncState } from '../../ui/layout/AsyncState';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { MaterialCard } from './MaterialCard';
import { classLabel } from './TeacherHomeworkClassesScreen';

type Props = { klass: HomeworkClass; onBack: () => void; onAdd: () => void };

/** F59 — what this class has for the subject; the teacher adds and removes it. */
export function TeacherMaterialsScreen({ klass, onBack, onAdd }: Props) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const queryKey = teacherKeys.materials(klass.assignment_id);
  const { data, loading, refreshing, error, refresh } = useRefreshableQuery({
    queryKey,
    queryFn: () => callAuthed<{ data: Material[] }>((token) => listMaterialsMobile(token, klass.assignment_id)),
  });
  const items = data?.data ?? [];

  async function remove(id: string) {
    setBusy(id);
    setFailed(false);
    try {
      await callAuthed((token) => removeMaterialMobile(token, klass.assignment_id, id));
    } catch {
      setFailed(true);
    }
    await queryClient.invalidateQueries({ queryKey });
    setBusy(null);
  }

  const askRemove = (item: Material) =>
    Alert.alert(t('teacher.materials.remove.title'), t('teacher.materials.remove.body'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('teacher.materials.remove'), style: 'destructive', onPress: () => void remove(item.id) },
    ]);

  return (
    <Screen tabBar={false} refreshing={refreshing} onRefresh={refresh}>
      <ScreenHeader
        title={t('teacher.materials.title')}
        subtitle={`${klass.subject_name}, ${classLabel(klass)}`}
        onBack={onBack}
      />
      <AsyncState loading={loading} error={error} errorMessage={t('materials.error.load')} onRetry={refresh}>
        <GlassButton onPress={onAdd}>{t('teacher.materials.add')}</GlassButton>
        {failed ? <Notice message={t('teacher.homework.error.save')} /> : null}
        <AsyncState
          loading={false}
          error={false}
          errorMessage=""
          empty={items.length === 0}
          emptyTitle={t('teacher.materials.empty')}
          emptyIcon={HomeworkTabIcon}
        >
          {items.map((item) => (
            <MaterialCard key={item.id} item={item}>
              <GlassButton
                size="sm"
                variant="secondary"
                loading={busy === item.id}
                disabled={busy != null}
                onPress={() => askRemove(item)}
                accessibilityLabel={`${t('teacher.materials.remove')}. ${item.title}`}
              >
                {t('teacher.materials.remove')}
              </GlassButton>
            </MaterialCard>
          ))}
        </AsyncState>
      </AsyncState>
    </Screen>
  );
}
