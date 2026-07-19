import { useState } from 'react';
import { CalendarIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn, toLocalIsoDate } from '@/lib/utils';

type DatePickerFieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  error?: string | null;
  className?: string;
  id?: string;
};

function parseIsoDate(value: string) {
  if (!value) return undefined;
  const date = new Date(`${value}T12:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function toIsoDate(date: Date | undefined) {
  if (!date) return '';
  return toLocalIsoDate(date);
}

function formatDisplayDate(date: Date) {
  return date.toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function DatePickerField({
  label,
  value,
  onChange,
  hint,
  error = null,
  className,
  id,
}: DatePickerFieldProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const inputId = id ?? label.replace(/\s+/g, '-').toLowerCase();
  const selected = parseIsoDate(value);
  const invalid = Boolean(error);
  const describedBy =
    [hint ? `${inputId}-hint` : null, error ? `${inputId}-error` : null].filter(Boolean).join(' ') ||
    undefined;

  return (
    <div className={cn('flex w-full min-w-0 flex-col gap-2', className)}>
      <Label htmlFor={inputId}>{label}</Label>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={inputId}
            type="button"
            variant="ghost"
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            className={cn(
              'h-auto min-h-[var(--spacing-touch)] w-full justify-start gap-2 border border-border bg-surface-elevated px-3 text-base font-normal hover:bg-surface-elevated',
              !value && 'text-muted-foreground',
              invalid && 'border-error',
            )}
          >
            <CalendarIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            {selected ? formatDisplayDate(selected) : t('admin.attendance.pickDate')}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto">
          <Calendar
            mode="single"
            selected={selected}
            onSelect={(date) => {
              onChange(toIsoDate(date));
              setOpen(false);
            }}
            defaultMonth={selected}
          />
        </PopoverContent>
      </Popover>
      {error ? (
        <p id={`${inputId}-error`} className="text-sm text-error" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={`${inputId}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
