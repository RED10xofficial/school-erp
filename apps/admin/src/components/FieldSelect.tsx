import { Children } from 'react';
import { useTranslation } from 'react-i18next';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectEmpty, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';

type FieldSelectOption = { value: string; label: string };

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
}: FieldSelectProps) {
  const { t } = useTranslation();
  const inputId = label.replace(/\s+/g, '-').toLowerCase();
  const emptyLabel = placeholder ?? t('roster.select');
  const optionCount = options ? options.length : Children.count(children);
  const isEmpty = optionCount === 0;

  return (
    <div className={cn('flex w-full min-w-0 flex-col gap-2', className)}>
      <Label htmlFor={inputId}>{label}</Label>
      <Select
        value={value || (!required && !isEmpty ? CLEAR_VALUE : undefined)}
        onValueChange={(next) => onChange(next === CLEAR_VALUE ? '' : next)}
        required={required}
      >
        <SelectTrigger id={inputId} aria-required={required || undefined}>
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
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))
                : children}
            </>
          )}
        </SelectContent>
      </Select>
    </div>
  );
}

export function FieldSelectItem({ value, children }: { value: string; children: React.ReactNode }) {
  return <SelectItem value={value}>{children}</SelectItem>;
}
