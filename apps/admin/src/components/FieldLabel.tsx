import { Label } from '@/components/ui/label';

type FieldLabelProps = {
  htmlFor: string;
  label: string;
  required?: boolean;
};

export function FieldLabel({ htmlFor, label, required }: FieldLabelProps) {
  return (
    <Label htmlFor={htmlFor}>
      {label}
      {required ? <span className="text-error"> *</span> : null}
    </Label>
  );
}
