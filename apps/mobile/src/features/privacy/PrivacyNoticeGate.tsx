import { Alert, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { ParentPrivacyView } from '../../api/privacy';
import { useActiveChild, useSelectedChild } from '../../providers/ActiveChildProvider';
import { useSession } from '../../providers/SessionProvider';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassButton } from '../../ui/glass/GlassButton';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { PrivacyNotice } from './PrivacyNotice';
import { useConsentDecision } from './useParentPrivacy';

/** F28 — shown to the primary guardian before anything else, once per child and notice version. */
export function PrivacyNoticeGate({ view }: { view: ParentPrivacyView }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const child = useSelectedChild();
  const { multiChild, setPickerOpen } = useActiveChild();
  const { signOut } = useSession();
  const { busy, error, decide } = useConsentDecision(view.student_id);
  const core = view.purposes.find((p) => p.purpose === 'core')!;

  const confirmRefuse = () =>
    Alert.alert(t('parent.privacy.stop.title'), t('parent.privacy.stop.body'), [
      { text: t('parent.privacy.cancel'), style: 'cancel' },
      { text: t('parent.privacy.stop.confirm'), style: 'destructive', onPress: () => void decide(core, false) },
    ]);

  return (
    <Screen tabBar={false}>
      <ScreenHeader title={t('parent.privacy.gate.title')} subtitle={child.display_name} />
      <PrivacyNotice contact={view.contact} />
      <Text style={styles.note}>{t('parent.privacy.gate.optional')}</Text>
      {error ? <Notice message={error} /> : null}
      <View style={styles.actions}>
        <GlassButton onPress={() => void decide(core, true)} loading={busy != null}>
          {t('parent.privacy.gate.agree')}
        </GlassButton>
        <GlassButton variant="secondary" onPress={confirmRefuse} disabled={busy != null}>
          {t('parent.privacy.gate.refuse')}
        </GlassButton>
        {multiChild ? (
          <GlassButton variant="ghost" onPress={() => setPickerOpen(true)} disabled={busy != null}>
            {t('parent.privacy.gate.switchChild')}
          </GlassButton>
        ) : null}
        <GlassButton variant="ghost" onPress={() => void signOut()} disabled={busy != null}>
          {t('auth.logout')}
        </GlassButton>
      </View>
    </Screen>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  note: { fontSize: typeScale.link, lineHeight: 20, fontFamily: fonts.regular, color: colors.textMuted },
  actions: { gap: spacing.sm },
}));
