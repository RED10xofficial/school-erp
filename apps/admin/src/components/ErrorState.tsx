type ErrorStateProps = {
  message: string;
};

export function ErrorState({ message }: ErrorStateProps) {
  return (
    <div
      className="rounded-md border-2 border-error bg-error-muted px-4 py-3 text-sm text-error"
      role="alert"
    >
      {message}
    </div>
  );
}
