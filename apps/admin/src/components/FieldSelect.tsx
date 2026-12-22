import { Children } from 'react';
import { useTranslation } from 'react-i18next';
import { Select, SelectContent, SelectEmpty, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { FieldLabel } from './FieldLabel';

type FieldSelectOption = { value: string; label: string; disabled?: boolean };

const CLEAR_VALUE = '__clear__';

type FieldSelectProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options?: FieldSelectOption[];
  children?: React.ReactNode;
  placeholder?: string;
  emptyMessage?: string;
  required?: boolean;
  className?: string;
  error?: string | null;
  highlighted?: boolean;
  shakeKey?: number;
  disabled?: boolean;
};

export function FieldSelect({
  label,
  value,
  onChange,
  options,
  children,
  placeholder,
  emptyMessage,
  required = true,
  className,
  error = null,
  highlighted = false,
  shakeKey = 0,
  disabled = false,
}: FieldSelectProps) {
  const { t } = useTranslation();
  const inputId = label.replace(/\s+/g, '-').toLowerCase();
  const emptyLabel = placeholder ?? t('roster.select');
  const optionCount = options ? options.length : Children.count(children);
  const isEmpty = optionCount === 0;
  const invalid = Boolean(error) || highlighted;
  const describedBy = error ? `${inputId}-error` : undefined;

  return (
    <div
      key={shakeKey}
      className={cn('flex w-full min-w-0 flex-col gap-2', shakeKey > 0 && 'field-shake', className)}
    >
      <FieldLabel htmlFor={inputId} label={label} required={required} />
      <Select
        disabled={disabled}
        value={value || (!required && !isEmpty ? CLEAR_VALUE : undefined)}
        onValueChange={(next) => onChange(next === CLEAR_VALUE ? '' : next)}
        required={required}
      >
        <SelectTrigger
          id={inputId}
          aria-required={required || undefined}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className={cn(invalid && 'border-error')}
        >
          <SelectValue placeholder={emptyLabel} />
        </SelectTrigger>
        <SelectContent empty={isEmpty}>
          {isEmpty ? (
            <SelectEmpty message={emptyMessage} />
          ) : (
            <>
              {!required ? (
                <SelectItem value={CLEAR_VALUE}>{emptyLabel}</SelectItem>
              ) : null}
              {options
                ? options.map((option) => (
                    <SelectItem key={option.value} value={option.value} disabled={option.disabled}>
                      {option.label}
                    </SelectItem>
                  ))
                : children}
            </>
          )}
        </SelectContent>
      </Select>
      {error ? (
        <p id={`${inputId}-error`} className="text-sm text-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function FieldSelectItem({ value, children }: { value: string; children: React.ReactNode }) {
  return <SelectItem value={value}>{children}</SelectItem>;
}
