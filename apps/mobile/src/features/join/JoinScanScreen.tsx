import { useRef, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useTranslation } from 'react-i18next';

import { joinCodeFrom } from '../../lib/join-code';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { radius, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassButton } from '../../ui/glass/GlassButton';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';

type JoinScanScreenProps = { onCode: (code: string) => void; onType: () => void };

/** F50 — reads the QR code of a slip. The picture stays on the phone and is not kept. */
export function JoinScanScreen({ onCode, onType }: JoinScanScreenProps) {
  const { t } = useTranslation();
  const styles = useStyles();
  const [permission, ask] = useCameraPermissions();
  const [other, setOther] = useState(false);
  // The camera reports the same code many times a second.
  const found = useRef(false);

  function read(data: string) {
    if (found.current) return;
    const code = joinCodeFrom(data);
    if (!code) return setOther(true);
    found.current = true;
    onCode(code);
  }

  return (
    <Screen tabBar={false}>
      <ScreenHeader title={t('join.scanner.title')} onBack={onType} />
      {permission?.granted ? (
        <>
          <Text style={styles.body}>{t('join.scanner.hint')}</Text>
          <View style={styles.frame}>
            <CameraView
              style={styles.camera}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={({ data }) => read(data)}
            />
          </View>
          {other ? <Notice tone="warning" message={t('join.scanner.other')} /> : null}
        </>
      ) : permission ? (
        <>
          <Text style={styles.body}>{t('join.scanner.ask')}</Text>
          <GlassButton onPress={() => void (permission.canAskAgain ? ask() : Linking.openSettings())}>
            {t(permission.canAskAgain ? 'join.scanner.allow' : 'join.scanner.settings')}
          </GlassButton>
        </>
      ) : null}
      <GlassButton variant="secondary" onPress={onType}>
        {t('join.scanner.type')}
      </GlassButton>
    </Screen>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  body: { fontSize: typeScale.body, lineHeight: 22, fontFamily: fonts.regular, color: colors.text },
  frame: { aspectRatio: 1, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: '#000000' },
  camera: { flex: 1 },
}));
