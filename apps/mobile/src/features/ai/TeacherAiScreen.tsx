import { useState } from 'react';
import { Share, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  correctInsightMobile,
  DIFFICULTIES,
  getClassInsightsMobile,
  getTopicsMobile,
  removeTopicMobile,
  saveTopicMobile,
  type ClassInsight,
  type Difficulty,
  type Topics,
} from '../../api/ai';
import { callAuthed } from '../../api/http';
import type { HomeworkClass } from '../../api/homework';
import { queryClient } from '../../api/query-client';
import { teacherKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { ChipRow } from '../../ui/form/ChipRow';
import { TextField } from '../../ui/form/TextField';
import { GlassButton } from '../../ui/glass/GlassButton';
import { GlassCard } from '../../ui/glass/GlassCard';
import { AsyncState } from '../../ui/layout/AsyncState';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { SegmentedControl } from '../../ui/layout/SegmentedControl';
import { classLabel } from '../homework/TeacherHomeworkClassesScreen';
import { useTeacherAi } from './useTeacherAi';

const TABS = ['write', 'topics', 'parents'] as const;
type Tab = (typeof TABS)[number];
type Kind = 'paper' | 'lesson';

const QUESTIONS = ['5', '10', '15', '20'] as const;
const MINUTES = ['30', '40', '60', '90'] as const;

/** F61 — AI help for one class and subject. */
export function TeacherAiScreen({ klass, onBack }: { klass: HomeworkClass; onBack: () => void }) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('write');
  return (
    <Screen tabBar={false}>
      <ScreenHeader
        title={t('teacher.ai.title')}
        subtitle={`${klass.subject_name}, ${classLabel(klass)}`}
        onBack={onBack}
      />
      <SegmentedControl
        options={TABS.map((value) => ({ value, label: t(`teacher.ai.tab.${value}`) }))}
        value={tab}
        onChange={setTab}
      />
      {tab === 'write' ? <WriteTab assignmentId={klass.assignment_id} /> : null}
      {tab === 'topics' ? <TopicsTab assignmentId={klass.assignment_id} /> : null}
      {tab === 'parents' ? <ParentsTab assignmentId={klass.assignment_id} /> : null}
    </Screen>
  );
}

/** Question papers and lesson plans. */
function WriteTab({ assignmentId }: { assignmentId: string }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const ai = useTeacherAi();
  const [kind, setKind] = useState<Kind>('paper');
  const [topic, setTopic] = useState('');
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [questions, setQuestions] = useState<(typeof QUESTIONS)[number]>('10');
  const [minutes, setMinutes] = useState<(typeof MINUTES)[number]>('40');
  const [draft, setDraft] = useState('');

  if (!ai.available) return <Notice tone="info" message={t('teacher.ai.error.off')} />;

  async function make() {
    const base = { assignment_id: assignmentId, topic: topic.trim() };
    const text = await ai.write(
      kind === 'paper'
        ? { ...base, kind, difficulty, questions: Number(questions) }
        : { ...base, kind, minutes: Number(minutes) },
    );
    if (text) setDraft(text);
  }

  return (
    <View style={styles.stack}>
      <ChipRow<Kind>
        options={(['paper', 'lesson'] as const).map((value) => ({ value, label: t(`teacher.ai.kind.${value}`) }))}
        value={kind}
        onChange={(value) => {
          setKind(value);
          setDraft('');
        }}
      />
      <TextField label={t('teacher.ai.topic')} value={topic} onChangeText={setTopic} maxLength={120} />
      {kind === 'paper' ? (
        <>
          <Text style={styles.label}>{t('teacher.ai.difficulty')}</Text>
          <ChipRow<Difficulty>
            options={DIFFICULTIES.map((value) => ({ value, label: t(`teacher.ai.difficulty.${value}`) }))}
            value={difficulty}
            onChange={setDifficulty}
          />
          <Text style={styles.label}>{t('teacher.ai.questions')}</Text>
          <ChipRow options={QUESTIONS.map((value) => ({ value, label: value }))} value={questions} onChange={setQuestions} />
        </>
      ) : (
        <>
          <Text style={styles.label}>{t('teacher.ai.minutes')}</Text>
          <ChipRow options={MINUTES.map((value) => ({ value, label: value }))} value={minutes} onChange={setMinutes} />
        </>
      )}
      {ai.error ? <Notice message={t(ai.error)} /> : null}
      <GlassButton onPress={() => void make()} loading={ai.busy} disabled={ai.busy || topic.trim().length < 2}>
        {t('teacher.ai.make')}
      </GlassButton>
      {draft ? (
        <>
          <Notice tone="info" message={t(ai.demo ? 'teacher.ai.demoNote' : 'teacher.ai.check')} />
          <TextField label={t('teacher.ai.draft')} value={draft} onChangeText={setDraft} multiline minHeight={240} />
          <GlassButton variant="secondary" onPress={() => void Share.share({ message: draft })}>
            {t('teacher.ai.share')}
          </GlassButton>
        </>
      ) : null}
    </View>
  );
}

/** Which topics the class found hard. Counts only: no child is named or stored. */
function TopicsTab({ assignmentId }: { assignmentId: string }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const [topic, setTopic] = useState('');
  const [struggled, setStruggled] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const queryKey = teacherKeys.aiTopics(assignmentId);
  const { data, loading, error, refresh } = useRefreshableQuery({
    queryKey,
    queryFn: () => callAuthed<Topics>((token) => getTopicsMobile(token, assignmentId)),
  });
  const items = data?.data ?? [];
  const total = data?.class_size ?? 0;
  const count = /^\d+$/.test(struggled) ? Number(struggled) : null;
  const ready = topic.trim().length >= 2 && count != null && count <= total && total > 0;

  async function change(action: (token: string) => ReturnType<typeof removeTopicMobile>) {
    setBusy(true);
    setFailed(false);
    try {
      await callAuthed(action);
      setTopic('');
      setStruggled('');
    } catch {
      setFailed(true);
    }
    await queryClient.invalidateQueries({ queryKey });
    setBusy(false);
  }

  return (
    <AsyncState loading={loading} error={error} errorMessage={t('teacher.ai.error.load')} onRetry={refresh}>
      <View style={styles.stack}>
        <TextField label={t('teacher.ai.topic')} value={topic} onChangeText={setTopic} maxLength={120} />
        <TextField
          label={t('teacher.ai.topics.struggled', { total })}
          value={struggled}
          onChangeText={setStruggled}
          keyboardType="number-pad"
          maxLength={3}
        />
        {failed ? <Notice message={t('teacher.ai.error.save')} /> : null}
        <GlassButton
          onPress={() =>
            void change((token) =>
              saveTopicMobile(token, assignmentId, { topic: topic.trim(), struggled: count!, total }),
            )
          }
          loading={busy}
          disabled={busy || !ready}
        >
          {t('teacher.ai.topics.add')}
        </GlassButton>
        {items.length === 0 ? <Notice tone="info" message={t('teacher.ai.topics.empty')} /> : null}
        {items.map((item) => (
          <GlassCard key={item.id} padding="lg" contentStyle={styles.card}>
            <Text style={styles.title}>{item.topic}</Text>
            <Text style={styles.body}>
              {t('teacher.ai.topics.result', {
                percent: Math.round((item.struggled / item.total) * 100),
                struggled: item.struggled,
                total: item.total,
              })}
            </Text>
            <GlassButton
              size="sm"
              variant="ghost"
              disabled={busy}
              onPress={() => void change((token) => removeTopicMobile(token, assignmentId, item.id))}
              accessibilityLabel={`${t('teacher.ai.topics.remove')}. ${item.topic}`}
            >
              {t('teacher.ai.topics.remove')}
            </GlassButton>
          </GlassCard>
        ))}
      </View>
    </AsyncState>
  );
}

/** What a parent is told about this subject, which the teacher can hide or correct. */
function ParentsTab({ assignmentId }: { assignmentId: string }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { data, loading, error, refresh } = useRefreshableQuery({
    queryKey: teacherKeys.aiInsights(assignmentId),
    queryFn: () => callAuthed<{ data: ClassInsight[] }>((token) => getClassInsightsMobile(token, assignmentId)),
  });
  return (
    <AsyncState loading={loading} error={error} errorMessage={t('teacher.ai.error.load')} onRetry={refresh}>
      <View style={styles.stack}>
        <Notice tone="info" message={t('teacher.ai.parents.hint')} />
        {(data?.data ?? []).map((row) => (
          <InsightCard key={row.student_id} assignmentId={assignmentId} row={row} />
        ))}
      </View>
    </AsyncState>
  );
}

function InsightCard({ assignmentId, row }: { assignmentId: string; row: ClassInsight }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState(row.note);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function save(hidden: boolean) {
    setBusy(true);
    setFailed(false);
    try {
      await callAuthed((token) =>
        correctInsightMobile(token, assignmentId, row.student_id, { hidden, note: note.trim() }),
      );
      await queryClient.invalidateQueries({ queryKey: teacherKeys.aiInsights(assignmentId) });
      setOpen(false);
    } catch {
      setFailed(true);
    }
    setBusy(false);
  }

  return (
    <GlassCard padding="lg" contentStyle={styles.card}>
      <Text style={styles.title}>{row.name}</Text>
      <Text style={styles.body}>{t(row.band ? `teacher.ai.band.${row.band}` : 'teacher.ai.band.none')}</Text>
      {row.hidden ? <Text style={styles.body}>{t('teacher.ai.parents.hidden')}</Text> : null}
      {row.note && !open ? <Text style={styles.body}>{row.note}</Text> : null}
      {open ? (
        <>
          <TextField label={t('teacher.ai.parents.note')} value={note} onChangeText={setNote} maxLength={300} multiline />
          {failed ? <Notice message={t('teacher.ai.error.save')} /> : null}
          <GlassButton size="sm" loading={busy} disabled={busy} onPress={() => void save(row.hidden)}>
            {t('teacher.ai.parents.save')}
          </GlassButton>
          <GlassButton size="sm" variant="secondary" disabled={busy} onPress={() => void save(!row.hidden)}>
            {t(row.hidden ? 'teacher.ai.parents.show' : 'teacher.ai.parents.hide')}
          </GlassButton>
        </>
      ) : (
        <GlassButton
          size="sm"
          variant="secondary"
          onPress={() => setOpen(true)}
          accessibilityLabel={`${t('teacher.ai.parents.correct')}. ${row.name}`}
        >
          {t('teacher.ai.parents.correct')}
        </GlassButton>
      )}
    </GlassCard>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  stack: { gap: spacing.md },
  card: { gap: spacing.sm },
  label: { fontSize: typeScale.link, fontFamily: fonts.semibold, color: colors.text },
  title: { fontSize: typeScale.headline, fontFamily: fonts.semibold, color: colors.text },
  body: { fontSize: typeScale.body, lineHeight: 22, fontFamily: fonts.regular, color: colors.text },
}));
