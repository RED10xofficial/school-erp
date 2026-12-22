import { useRef } from 'react';
import { Button } from './Button';

type FileButtonProps = {
  label: string;
  accept: string;
  disabled?: boolean;
  onPick: (file: File) => void;
};

/** A normal button that opens the computer's file picker. */
export function FileButton({ label, accept, disabled, onPick }: FileButtonProps) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button type="button" disabled={disabled} onClick={() => input.current?.click()}>
        {label}
      </Button>
      <input
        ref={input}
        type="file"
        accept={accept}
        className="hidden"
        aria-label={label}
        onChange={(event) => {
          const picked = event.target.files?.[0];
          // Cleared so choosing the same, corrected file again still counts as a change.
          event.target.value = '';
          if (picked) onPick(picked);
        }}
      />
    </>
  );
}
