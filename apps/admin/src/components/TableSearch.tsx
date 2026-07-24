import { Input } from './Input';

type TableSearchProps = {
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder: string;
  id?: string;
};

export function TableSearch({ value, onChange, label, placeholder, id = 'table-search' }: TableSearchProps) {
  return (
    <Input
      id={id}
      label={label}
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}
