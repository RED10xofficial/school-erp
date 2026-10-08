import { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassPanel } from '../components/GlassPanel';
import { GlassPressable } from '../components/GlassPressable';
import { GlassPrimaryButton } from '../components/GlassPrimaryButton';
import { GlassSurface } from '../components/GlassSurface';
import { MobileDatePickerField } from '../components/MobileDatePickerField';
import type { LeaveApplication } from '../lib/api';
import {
  createLinkedContactLeaveApplicationMobile,
  updateLinkedContactLeaveApplicationMobile,
} from '../lib/api';
import { isoToLocalDate, todayIsoLocal } from '../lib/dates';
import { getSessionToken } from '../lib/session';
import { glassScrollInsets } from '../theme/glassInsets';
import { colors, radius, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type ParentLeaveApplyScreenProps = {
  onBack: () => void;
  onSaved: () => void;
  editApplication?: LeaveApplication | null;
  initialStartDate?: string;
  initialEndDate?: string;
};

export function ParentLeaveApplyScreen({
  onBack,
  onSaved,
  editApplication = null,
  initialStartDate,
  initialEndDate,
}: ParentLeaveApplyScreenProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const isEdit = editApplication != null;
  const [startDate, setStartDate] = useState(
    editApplication?.start_date ?? initialStartDate ?? todayIsoLocal(),
  );
  const [endDate, setEndDate] = useState(
    editApplication?.end_date ?? initialEndDate ?? todayIsoLocal(),
  );
  const [reason, setReason] = useState(editApplication?.reason ?? '');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit() {
    setSubmitError(null);

    if (!reason.trim()) {
      setSubmitError(t('parent.leave.validation.reasonRequired'));
      return;
    }
    if (isoToLocalDate(endDate) < isoToLocalDate(startDate)) {
      setSubmitError(t('parent.leave.validation.endBeforeStart'));
      return;
    }

    setSubmitting(true);
    const token = await getSessionToken();
    if (!token) {
      setSubmitError(t('parent.leave.error.submit'));
      setSubmitting(false);
      return;
    }

    const payload = {
      start_date: startDate,
      end_date: endDate,
      reason: reason.trim(),
    };

    const result = isEdit
      ? await updateLinkedContactLeaveApplicationMobile(token, editApplication.id, payload)
      : await createLinkedContactLeaveApplicationMobile(token, payload);

    setSubmitting(false);
    if (result.status === 409) {
      setSubmitError(
        isEdit ? t('parent.leave.error.notPending') : t('parent.leave.error.overlap'),
      );
      return;
    }
    if (!result.ok) {
      setSubmitError(t('parent.leave.error.submit'));
      return;
    }
    onSaved();
  }

  return (
    <View style={styles.root}>
      <GlassPressable
        haptic="light"
        onPress={onBack}
        accessibilityRole="button"
        accessibilityLabel={t('parent.leave.back')}
        style={[styles.backRow, { paddingTop: insets.top + spacing.sm }]}
      >
        <Text style={styles.backLabel}>‹ {t('parent.leave.back')}</Text>
      </GlassPressable>
      <ScrollView
        contentContainerStyle={glassScrollInsets({ tabBar: true, logout: false })}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.title}>
          {isEdit ? t('parent.leave.editTitle') : t('parent.leave.title')}
        </Text>
        <GlassPanel style={styles.form}>
          {submitError ? (
            <View style={styles.errorBox} accessibilityLiveRegion="polite">
              <Text style={styles.errorText}>{submitError}</Text>
            </View>
          ) : null}
          <MobileDatePickerField
            label={t('parent.leave.startDate')}
            value={startDate}
            onChange={(iso) => {
              setStartDate(iso);
              if (isoToLocalDate(iso) > isoToLocalDate(endDate)) setEndDate(iso);
              if (submitError) setSubmitError(null);
            }}
            minimumDate={isoToLocalDate(todayIsoLocal())}
            accessibilityLabel={t('parent.leave.startDate')}
          />
          <MobileDatePickerField
            label={t('parent.leave.endDate')}
            value={endDate}
            onChange={(iso) => {
              setEndDate(iso);
              if (submitError) setSubmitError(null);
            }}
            minimumDate={isoToLocalDate(startDate)}
            accessibilityLabel={t('parent.leave.endDate')}
          />
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>{t('parent.leave.reason')}</Text>
            <GlassSurface
              variant="field"
              borderRadius={radius.lg}
              liquid={false}
              tinted={false}
              style={styles.reasonSurface}
            >
              <TextInput
                value={reason}
                onChangeText={(text) => {
                  setReason(text);
                  if (submitError) setSubmitError(null);
                }}
                placeholder={t('parent.leave.reasonPlaceholder')}
                placeholderTextColor={colors.fieldPlaceholder}
                style={[styles.input, styles.reasonInput]}
                multiline
                textAlignVertical="top"
                accessibilityLabel={t('parent.leave.reason')}
              />
            </GlassSurface>
          </View>
          <GlassPrimaryButton
            onPress={() => void handleSubmit()}
            disabled={submitting}
            loading={submitting}
            accessibilityLabel={isEdit ? t('parent.leave.save') : t('parent.leave.submit')}
            style={styles.submit}
          >
            {isEdit ? t('parent.leave.save') : t('parent.leave.submit')}
          </GlassPrimaryButton>
        </GlassPanel>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  backRow: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    minHeight: touch.min,
    justifyContent: 'center',
  },
  backLabel: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.primaryBrand,
  },
  title: {
    fontSize: typeScale.display,
    fontFamily: fonts.semibold,
    color: colors.text,
    marginBottom: spacing.lg,
  },
  form: { gap: spacing.lg, padding: spacing.lg },
  fieldGroup: { gap: spacing.sm },
  label: {
    fontFamily: fonts.semibold,
    color: colors.primaryBrand,
    fontSize: typeScale.link,
  },
  reasonSurface: { minHeight: 120 },
  input: {
    flex: 1,
    fontSize: typeScale.input,
    fontFamily: fonts.regular,
    color: colors.text,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
    minHeight: touch.comfort,
  },
  reasonInput: {
    minHeight: 120,
    paddingTop: spacing.md,
  },
  submit: { marginTop: spacing.sm },
  errorBox: {
    backgroundColor: colors.errorMuted,
    borderColor: colors.error,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    alignSelf: 'stretch',
  },
  errorText: {
    color: colors.error,
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
  },
});
