import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { colors } from '../theme/tokens';

type AuthIconProps = {
  color?: string;
  size?: number;
};

export function EyeIcon({ color = colors.profileSheetMuted, size = 22 }: AuthIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden>
      <Path
        d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"
        fill="none"
        stroke={color}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Circle cx={12} cy={12} r={3} fill="none" stroke={color} strokeWidth={1.75} />
    </Svg>
  );
}

export function EyeOffIcon({ color = colors.profileSheetMuted, size = 22 }: AuthIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden>
      <Path
        d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61M2 2l20 20"
        fill="none"
        stroke={color}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function UserIcon() {
  return (
    <View style={styles.wrap} accessibilityElementsHidden>
      <View style={styles.head} />
      <View style={styles.body} />
    </View>
  );
}

export function MailIcon() {
  return (
    <View style={styles.wrap} accessibilityElementsHidden>
      <View style={styles.mail} />
    </View>
  );
}

export function LockIcon() {
  return (
    <View style={styles.wrap} accessibilityElementsHidden>
      <View style={styles.lockBody} />
      <View style={styles.lockShackle} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: 20, height: 20, alignItems: 'center', justifyContent: 'center' },
  head: {
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: colors.profileSheetText,
    marginBottom: 1,
  },
  body: {
    width: 14,
    height: 7,
    borderTopLeftRadius: 7,
    borderTopRightRadius: 7,
    borderWidth: 1.5,
    borderColor: colors.profileSheetText,
    borderBottomWidth: 0,
  },
  mail: {
    width: 16,
    height: 11,
    borderWidth: 1.5,
    borderColor: colors.profileSheetText,
    borderRadius: 2,
  },
  lockBody: {
    width: 12,
    height: 9,
    borderWidth: 1.5,
    borderColor: colors.profileSheetText,
    borderRadius: 2,
    marginTop: 6,
  },
  lockShackle: {
    position: 'absolute',
    top: 2,
    width: 8,
    height: 7,
    borderWidth: 1.5,
    borderColor: colors.profileSheetText,
    borderBottomWidth: 0,
    borderTopLeftRadius: 5,
    borderTopRightRadius: 5,
  },
});
