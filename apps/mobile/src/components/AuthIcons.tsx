import { StyleSheet, View } from 'react-native';
import { colors } from '../theme/tokens';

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
    borderColor: colors.textMuted,
    marginBottom: 1,
  },
  body: {
    width: 14,
    height: 7,
    borderTopLeftRadius: 7,
    borderTopRightRadius: 7,
    borderWidth: 1.5,
    borderColor: colors.textMuted,
    borderBottomWidth: 0,
  },
  mail: {
    width: 16,
    height: 11,
    borderWidth: 1.5,
    borderColor: colors.textMuted,
    borderRadius: 2,
  },
  lockBody: {
    width: 12,
    height: 9,
    borderWidth: 1.5,
    borderColor: colors.textMuted,
    borderRadius: 2,
    marginTop: 6,
  },
  lockShackle: {
    position: 'absolute',
    top: 2,
    width: 8,
    height: 7,
    borderWidth: 1.5,
    borderColor: colors.textMuted,
    borderBottomWidth: 0,
    borderTopLeftRadius: 5,
    borderTopRightRadius: 5,
  },
});
