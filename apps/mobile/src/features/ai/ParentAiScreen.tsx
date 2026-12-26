import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  acceptAiConsentMobile,
  AI_TOPICS,
  askAiMobile,
  getParentAiMobile,
  withdrawAiConsentMobile,
  type AiReply,
  type AiTopic,
  type ParentAiView,
} from '../../api/ai';
import { ApiError, callAuthed, callConsented } from '../../api/http';
import { invalidateParentData } from '../../api/query-client';
import { parentKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import { useSelectedChild } from '../../providers/ActiveChildProvider';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassButton } from '../../ui/glass/GlassButton';
import { GlassCard } from '../../ui/glass/GlassCard';
import { AsyncState } from '../../ui/layout/AsyncState';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { ReplyFollowUps } from './ReplyFollowUps';
import { RobotHead, type RobotMood } from './RobotHead';

const ROBOT_SIZE = 128;

const KNOWN_ERRORS: Record<string, string> = {
  AI_DISABLED: 'parent.ai.off',
  AI_UNAVAILABLE: 'parent.ai.off',
  AI_CONSENT_REQUIRED: 'parent.ai.waiting.body',
  AI_NO_DATA: 'parent.ai.error.noData',
  AI_SCRUB_FAILED: 'parent.ai.error.scrub',
  RATE_LIMITED: 'parent.ai.error.rate',
};

/**
 * F16 — progress help the parent asks for; nothing runs until a topic is pressed (AC 1).
 * The primary guardian's agreement comes first (AC 2, 3). Topics are fixed, so no typed text
 * that could name the child ever reaches the AI step.
 */
export function ParentAiScreen({ studentId }: { studentId: string }) {
  const { t, i18n } = useTranslation();
  const styles = useStyles();
  const child = useSelectedChild();
  const [busy, setBusy] = useState<AiTopic | 'consent' | null>(null);
  const [reply, setReply] = useState<AiReply | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, loading, refreshing, error, refresh } = useRefreshableQuery({
    queryKey: parentKeys.ai(studentId),
    queryFn: () => callConsented<ParentAiView>(getParentAiMobile),
  });
  const view = data && !data.frozen ? data.data : null;
  const agreed = view?.consent.status === 'accepted';

  let mood: RobotMood = 'idle';
  if (busy && busy !== 'consent') mood = 'thinking';
  else if (actionError) mood = 'error';
  else if (reply) mood = 'happy';

  async function run(kind: AiTopic | 'consent', action: () => Promise<void>) {
    setBusy(kind);
    setActionError(null);
    try {
      await action();
    } catch (e) {
      const code = e instanceof ApiError ? e.code : '';
      setActionError(t(KNOWN_ERRORS[code] ?? 'parent.ai.error.generic'));
      // Access may have changed on another phone: show the current state.
      if (e instanceof ApiError && (e.status === 403 || e.status === 409)) {
        setReply(null);
        await invalidateParentData(studentId);
      }
    } finally {
      setBusy(null);
    }
  }

  const ask = (topic: AiTopic) =>
    run(topic, async () => {
      setReply(null);
      const language = i18n.language.startsWith('ml') ? 'ml' : 'en';
      setReply(await callAuthed<AiReply>((token) => askAiMobile(token, topic, language)));
    });

  const agree = (current: ParentAiView) =>
    run('consent', async () => {
      await callAuthed((token) => acceptAiConsentMobile(token, current));
      await invalidateParentData(studentId);
    });

  const withdraw = () =>
    run('consent', async () => {
      await callAuthed(withdrawAiConsentMobile);
      setReply(null);
      await invalidateParentData(studentId);
    });

  const confirmWithdraw = () =>
    Alert.alert(t('parent.ai.withdraw.title'), t('parent.ai.withdraw.body'), [
      { text: t('parent.ai.withdraw.cancel'), style: 'cancel' },
      { text: t('parent.ai.withdraw.confirm'), style: 'destructive', onPress: () => void withdraw() },
    ]);

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <ScreenHeader title={t('parent.ai.title')} subtitle={child.display_name} />
      <View style={styles.robot}>
        <RobotHead mood={mood} size={ROBOT_SIZE} />
      </View>
      <AsyncState
        loading={loading}
        error={error}
        errorMessage={t('parent.ai.error.load')}
        onRetry={refresh}
        frozen={data?.frozen ?? false}
        frozenMessage={t('parent.ai.frozen')}
      >
        <View style={styles.stack}>
          {actionError ? <Notice message={actionError} /> : null}
          {view && !view.available ? <Notice tone="info" message={t('parent.ai.off')} /> : null}

          {view?.available && !agreed && view.is_primary_guardian ? (
            <GlassCard padding="lg" contentStyle={styles.card}>
              <Text style={styles.cardTitle} accessibilityRole="header">
                {t('parent.ai.consent.title')}
              </Text>
              <Text style={styles.body}>{t('parent.ai.consent.uses')}</Text>
              <Text style={styles.body}>{t('parent.ai.consent.never')}</Text>
              <Text style={styles.body}>
                {view.recipient
                  ? t('parent.ai.consent.whereService', {
                      host: view.recipient.host,
                      location: view.recipient.data_location,
                    })
                  : t('parent.ai.consent.where')}
              </Text>
              <Text style={styles.body}>{t('parent.ai.consent.choice')}</Text>
              <GlassButton onPress={() => void agree(view)} loading={busy === 'consent'}>
                {t('parent.ai.consent.agree')}
              </GlassButton>
            </GlassCard>
          ) : null}

          {view?.available && !agreed && !view.is_primary_guardian ? (
            <Notice tone="info" title={t('parent.ai.waiting.title')} message={t('parent.ai.waiting.body')} />
          ) : null}

          {view?.available && agreed ? (
            <>
              <Text style={styles.body}>{t('parent.ai.intro')}</Text>
              <View style={styles.topics}>
                {AI_TOPICS.map((topic) => (
                  <GlassButton
                    key={topic}
                    variant="secondary"
                    onPress={() => void ask(topic)}
                    disabled={busy != null}
                    loading={busy === topic}
                  >
                    {t(`parent.ai.topic.${topic}`)}
                  </GlassButton>
                ))}
              </View>
              {reply ? (
                <GlassCard padding="lg" contentStyle={styles.card}>
                  <View accessibilityLiveRegion="polite" style={styles.card}>
                    <Text style={styles.cardTitle} accessibilityRole="header">
                      {t(`parent.ai.topic.${reply.topic}`)}
                    </Text>
                    <Text style={styles.body} selectable>
                      {reply.reply}
                    </Text>
                  </View>
                  <Text style={styles.meta}>
                    {t(reply.provider === 'demo' ? 'parent.ai.demoNote' : 'parent.ai.disclaimer')}
                  </Text>
                </GlassCard>
              ) : null}
              {reply ? <ReplyFollowUps reply={reply} studentId={studentId} /> : null}
            </>
          ) : null}

          {agreed && view?.is_primary_guardian ? (
            <GlassButton variant="ghost" onPress={confirmWithdraw} disabled={busy != null}>
              {t('parent.ai.withdraw.action')}
            </GlassButton>
          ) : null}
        </View>
      </AsyncState>
    </Screen>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  robot: { alignItems: 'center' },
  stack: { gap: spacing.md },
  topics: { gap: spacing.sm },
  card: { gap: spacing.sm },
  cardTitle: { fontSize: typeScale.headline, fontFamily: fonts.semibold, color: colors.text },
  body: { fontSize: typeScale.body, lineHeight: 22, fontFamily: fonts.regular, color: colors.text },
  meta: { fontSize: typeScale.caption, fontFamily: fonts.regular, color: colors.textMuted },
}));
