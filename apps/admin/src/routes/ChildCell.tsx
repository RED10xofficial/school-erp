import { Link } from 'react-router-dom';

type Props = { child: { student_id: string; student_name: string; class_label: string; admission_no: string } };

/** The child in a table row, with a link to the student page. */
export function ChildCell({ child }: Props) {
  return (
    <>
      <Link to={`/admin/students/${child.student_id}`} className="font-medium text-primary hover:underline">
        {child.student_name}
      </Link>
      <div className="text-sm text-muted-foreground">
        {child.class_label} · {child.admission_no}
      </div>
    </>
  );
}
