import { useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  createLinkedContactLeaveApplicationMobile,
  updateLinkedContactLeaveApplicationMobile,
  type DayPart,
  type LeaveApplication,
} from '../../api/leave';
import { isoToLocalDate, todayIsoLocal } from '../../lib/dates';
import { getSessionToken } from '../../lib/session';
import { useSelectedChild } from '../../providers/ActiveChildProvider';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { AttachmentsField } from '../../ui/files/AttachmentsField';
import { useAttachments } from '../../ui/files/useAttachments';
import { TextField } from '../../ui/form/TextField';
import { GlassButton } from '../../ui/glass/GlassButton';
import { GlassCard } from '../../ui/glass/GlassCard';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { SegmentedControl } from '../../ui/layout/SegmentedControl';
import { MobileDatePickerField } from '../../ui/MobileDatePickerField';

const DAY_PARTS: DayPart[] = ['full', 'morning', 'afternoon'];

type ParentLeaveApplyScreenProps = {
  onBack: () => void;
  onSaved: () => void;
  editApplication?: LeaveApplication | null;
  initialStartDate?: string;
  initialEndDate?: string;
};

/** Create or edit a pending leave application for the active child. */
export function ParentLeaveApplyScreen({
  onBack,
  onSaved,
  editApplication = null,
  initialStartDate,
  initialEndDate,
}: ParentLeaveApplyScreenProps) {
  const { t } = useTranslation();
  const styles = useStyles();
  const child = useSelectedChild();
  const isEdit = editApplication != null;
  const [startDate, setStartDate] = useState(editApplication?.start_date ?? initialStartDate ?? todayIsoLocal());
  const [endDate, setEndDate] = useState(editApplication?.end_date ?? initialEndDate ?? todayIsoLocal());
  const [dayPart, setDayPart] = useState<DayPart>(editApplication?.day_part ?? 'full');
  const certificates = useAttachments();
  const oneDay = startDate === endDate;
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
      day_part: oneDay ? dayPart : 'full',
      reason: reason.trim(),
    } as const;
    const result = isEdit
      ? await updateLinkedContactLeaveApplicationMobile(token, editApplication.id, payload)
      : await createLinkedContactLeaveApplicationMobile(token, {
          ...payload,
          files: certificates.files.map((file) => file.id),
        });
    setSubmitting(false);

    if (result.status === 409) {
      setSubmitError(isEdit ? t('parent.leave.error.notPending') : t('parent.leave.error.overlap'));
      return;
    }
    if (!result.ok) {
      setSubmitError(t('parent.leave.error.submit'));
      return;
    }
    onSaved();
  }

  const clearError = () => {
    if (submitError) setSubmitError(null);
  };
  const submitLabel = isEdit ? t('parent.leave.save') : t('parent.leave.submit');

  return (
    <Screen tabBar={false}>
      <ScreenHeader
        title={isEdit ? t('parent.leave.editTitle') : t('parent.leave.title')}
        subtitle={child.display_name}
        onBack={onBack}
        backLabel={t('parent.leave.back')}
      />
      {submitError ? <Notice message={submitError} /> : null}
      <GlassCard padding="lg" contentStyle={styles.form}>
        <View style={styles.dates}>
          <View style={styles.date}>
            <MobileDatePickerField
              label={t('parent.leave.startDate')}
              value={startDate}
              onChange={(iso) => {
                setStartDate(iso);
                if (isoToLocalDate(iso) > isoToLocalDate(endDate)) setEndDate(iso);
                clearError();
              }}
              minimumDate={isoToLocalDate(todayIsoLocal())}
            />
          </View>
          <View style={styles.date}>
            <MobileDatePickerField
              label={t('parent.leave.endDate')}
              value={endDate}
              onChange={(iso) => {
                setEndDate(iso);
                clearError();
              }}
              minimumDate={isoToLocalDate(startDate)}
            />
          </View>
        </View>
        {oneDay ? (
          <View style={styles.part}>
            <Text style={styles.label}>{t('leave.dayPart.label')}</Text>
            <SegmentedControl
              options={DAY_PARTS.map((value) => ({ value, label: t(`leave.dayPart.${value}`) }))}
              value={dayPart}
              onChange={(value) => {
                setDayPart(value);
                clearError();
              }}
            />
          </View>
        ) : null}
        <TextField
          label={t('parent.leave.reason')}
          value={reason}
          onChangeText={(text) => {
            setReason(text);
            clearError();
          }}
          placeholder={t('parent.leave.reasonPlaceholder')}
          multiline
          minHeight={132}
        />
        {isEdit ? null : (
          <View style={styles.part}>
            <AttachmentsField attachments={certificates} label={t('leave.certificate.optional')} photoNote={false} />
            <Text style={styles.hint}>{t('leave.certificate.hint')}</Text>
          </View>
        )}
      </GlassCard>
      <GlassButton onPress={() => void handleSubmit()} loading={submitting} disabled={certificates.adding} accessibilityLabel={submitLabel}>
        {submitLabel}
      </GlassButton>
    </Screen>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  form: { gap: spacing.lg },
  dates: { flexDirection: 'row', gap: spacing.md },
  date: { flex: 1 },
  part: { gap: spacing.sm },
  label: { fontSize: typeScale.link, fontFamily: fonts.semibold, color: colors.textMuted },
  hint: { fontSize: typeScale.link, lineHeight: 20, fontFamily: fonts.regular, color: colors.textMuted },
}));
