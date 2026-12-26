import { useTranslation } from 'react-i18next';

import { listChildMaterialsMobile, type SubjectMaterials } from '../../api/homework';
import { callConsentedList } from '../../api/http';
import { parentKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import { useSelectedChild } from '../../providers/ActiveChildProvider';
import { HomeworkTabIcon } from '../../ui/icons/TabIcons';
import { AsyncState } from '../../ui/layout/AsyncState';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { Section } from '../../ui/layout/Section';
import { MaterialCard } from './MaterialCard';

/** F59 — notes and worksheets of the child's class, by subject. */
export function StudyMaterialScreen({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  const child = useSelectedChild();
  const { data, loading, refreshing, error, refresh } = useRefreshableQuery({
    queryKey: parentKeys.materials(child.student_id),
    queryFn: () => callConsentedList<SubjectMaterials>(listChildMaterialsMobile),
  });
  const subjects = data?.items ?? [];
  return (
    <Screen tabBar={false} refreshing={refreshing} onRefresh={refresh}>
      <ScreenHeader title={t('parent.materials.title')} subtitle={child.display_name} onBack={onBack} />
      <AsyncState
        loading={loading}
        error={error}
        errorMessage={t('materials.error.load')}
        onRetry={refresh}
        frozen={data?.frozen}
        frozenMessage={t('parent.privacy.frozen')}
        empty={subjects.length === 0}
        emptyTitle={t('parent.materials.empty')}
        emptyIcon={HomeworkTabIcon}
      >
        {subjects.map((subject) => (
          <Section key={subject.subject_id} title={subject.subject_name}>
            {subject.items.map((item) => (
              <MaterialCard key={item.id} item={item} />
            ))}
          </Section>
        ))}
      </AsyncState>
    </Screen>
  );
}
