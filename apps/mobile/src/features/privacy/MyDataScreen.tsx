import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { getMyDataMobile, type MyData } from '../../api/data-requests';
import { callConsented } from '../../api/http';
import { parentKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import { formatDateLabel, localDateToIso } from '../../lib/dates';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { spacing } from '../../theme/tokens';
import { GlassButton } from '../../ui/glass/GlassButton';
import { AsyncState } from '../../ui/layout/AsyncState';
import { ListGroup } from '../../ui/layout/ListGroup';
import { ListRow } from '../../ui/layout/ListRow';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { Section } from '../../ui/layout/Section';

const RECORDS = [
  'attendance',
  'marks',
  'homework',
  'meetings',
  'chat',
  'announcements',
  'leave',
  'pickups',
  'pickupPeople',
  'health',
  'healthDetails',
  'fees',
  'services',
  'consents',
  'cases',
] as const;

type Props = { studentId: string; onBack: () => void; onAskCorrection: () => void };

/** F30 — what the school holds in the app about the child and the guardian who is signed in. */
export function MyDataScreen({ studentId, onBack, onAskCorrection }: Props) {
  const { t, i18n } = useTranslation();
  const styles = useStyles();
  const { data, loading, refreshing, error, refresh } = useRefreshableQuery({
    queryKey: parentKeys.myData(studentId),
    queryFn: () => callConsented<MyData>(getMyDataMobile),
  });
  const view = data && !data.frozen ? data.data : null;

  function keptFor(row: (typeof RECORDS)[number]) {
    if (row === 'pickupPeople') return t('parent.myData.kept.untilRemoved');
    // Early pickups, medicines and sick-room visits are kept as long as leave applications.
    const record = row === 'pickups' || row === 'health' ? 'leave' : row;
    if (!view || !(record in view.kept_months)) return t('parent.myData.kept.record');
    const months = view.kept_months[record as keyof MyData['kept_months']];
    if (months === null) return t('parent.myData.kept.open');
    return months === 12 ? t('parent.myData.kept.year') : t('parent.myData.kept.years', { years: months / 12 });
  }

  return (
    <Screen tabBar={false} refreshing={refreshing} onRefresh={refresh}>
      <ScreenHeader title={t('parent.myData.title')} subtitle={view?.child.name} onBack={onBack} />
      <AsyncState
        loading={loading}
        error={error}
        errorMessage={t('parent.myData.error')}
        onRetry={refresh}
        frozen={data?.frozen}
        frozenMessage={t('parent.privacy.frozen')}
      >
        {view ? (
          <View style={styles.stack}>
            <Section title={t('parent.myData.child')}>
              <ListGroup inset={false}>
                <ListRow title={view.child.name} meta={t('parent.myData.name')} />
                <ListRow title={view.child.admission_no} meta={t('parent.myData.admissionNo')} />
                <ListRow
                  title={`${view.child.class_name} ${view.child.division_name}`.trim()}
                  meta={t('parent.myData.class')}
                />
                {view.child.admitted_on ? (
                  <ListRow
                    title={formatDateLabel(view.child.admitted_on.slice(0, 10), i18n.language)}
                    meta={t('parent.myData.admittedOn')}
                  />
                ) : null}
              </ListGroup>
            </Section>
            <Section title={t('parent.myData.you')} footnote={t('parent.myData.othersNote')}>
              <ListGroup inset={false}>
                <ListRow title={view.guardian.name} meta={t('parent.myData.name')} />
                <ListRow title={view.guardian.email} meta={t('parent.myData.email')} />
                <ListRow title={view.guardian.phone ?? t('parent.myData.none')} meta={t('parent.myData.phone')} />
              </ListGroup>
            </Section>
            <Section title={t('parent.myData.records')} footnote={t('parent.myData.recordsNote')}>
              <ListGroup inset={false}>
                {RECORDS.map((record) => (
                  <ListRow
                    key={record}
                    title={t(`parent.myData.record.${record}`)}
                    subtitle={keptFor(record)}
                  />
                ))}
              </ListGroup>
            </Section>
            {view.chat_openings.length > 0 ? (
              <Section title={t('parent.myData.openings')} footnote={t('parent.myData.openingsNote')}>
                <ListGroup inset={false}>
                  {view.chat_openings.map((o) => (
                    <ListRow
                      key={`${o.at}-${o.subject_name}`}
                      title={`${o.subject_name}, ${formatDateLabel(localDateToIso(new Date(o.at)), i18n.language)}`}
                      subtitle={o.reason}
                    />
                  ))}
                </ListGroup>
              </Section>
            ) : null}
            <GlassButton variant="secondary" onPress={onAskCorrection}>
              {t('parent.myData.ask')}
            </GlassButton>
          </View>
        ) : null}
      </AsyncState>
    </Screen>
  );
}

const useStyles = createThemedStyles(() => ({ stack: { gap: spacing.lg } }));
