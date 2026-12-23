import { useTranslation } from 'react-i18next';

import {
  listTeacherHomeworkMobile,
  type HomeworkClass,
  type TeacherHomework,
  type TeacherHomeworkPage,
} from '../../api/homework';
import { callAuthed } from '../../api/http';
import { teacherKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import { formatDateLabel, todayIsoLocal } from '../../lib/dates';
import { GlassButton } from '../../ui/glass/GlassButton';
import { HomeworkTabIcon } from '../../ui/icons/TabIcons';
import { AsyncState } from '../../ui/layout/AsyncState';
import { ListGroup } from '../../ui/layout/ListGroup';
import { ListRow } from '../../ui/layout/ListRow';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { Section } from '../../ui/layout/Section';
import { classLabel } from './TeacherHomeworkClassesScreen';

type Props = {
  klass: HomeworkClass;
  onBack: () => void;
  onAdd: () => void;
  onEdit: (homework: TeacherHomework) => void;
};

/** F33 — homework set for one class and subject, with how many families saw or finished it. */
export function TeacherHomeworkListScreen({ klass, onBack, onAdd, onEdit }: Props) {
  const { t, i18n } = useTranslation();
  const { data, loading, refreshing, error, refresh } = useRefreshableQuery({
    queryKey: teacherKeys.homework(klass.assignment_id),
    queryFn: () =>
      callAuthed<TeacherHomeworkPage>((token) => listTeacherHomeworkMobile(token, klass.assignment_id)),
  });
  const items = data?.data ?? [];
  const today = todayIsoLocal();
  const upcoming = items.filter((item) => item.due_on >= today);
  const past = items.filter((item) => item.due_on < today).reverse();

  const group = (rows: TeacherHomework[]) => (
    <ListGroup inset={false}>
      {rows.map((item) => {
        const due = t('teacher.homework.due', { date: formatDateLabel(item.due_on, i18n.language) });
        const counts = t('teacher.homework.counts', { seen: item.seen, done: item.done, total: data?.students ?? 0 });
        return (
          <ListRow
            key={item.id}
            title={item.title}
            subtitle={due}
            meta={counts}
            onPress={() => onEdit(item)}
            accessibilityLabel={`${item.title}. ${due}. ${counts}`}
          />
        );
      })}
    </ListGroup>
  );

  return (
    <Screen tabBar={false} refreshing={refreshing} onRefresh={refresh}>
      <ScreenHeader title={klass.subject_name} subtitle={classLabel(klass)} onBack={onBack} />
      <AsyncState
        loading={loading}
        error={error}
        errorMessage={t('teacher.homework.error.load')}
        onRetry={refresh}
      >
        <GlassButton onPress={onAdd}>{t('teacher.homework.add')}</GlassButton>
        <AsyncState
          loading={false}
          error={false}
          errorMessage=""
          empty={items.length === 0}
          emptyTitle={t('teacher.homework.empty')}
          emptyIcon={HomeworkTabIcon}
        >
          {upcoming.length > 0 ? <Section title={t('teacher.homework.upcoming')}>{group(upcoming)}</Section> : null}
          {past.length > 0 ? <Section title={t('teacher.homework.past')}>{group(past)}</Section> : null}
        </AsyncState>
      </AsyncState>
    </Screen>
  );
}
