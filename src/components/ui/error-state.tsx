type ErrorStateProps = {
  title?: string;
  description: string;
  onRetry?: () => void;
};

export function ErrorState({
  title = "Konten tidak dapat dimuat",
  description,
  onRetry,
}: ErrorStateProps) {
  return (
    <section aria-live="assertive" className="ui-state error-state" role="alert">
      <h2>{title}</h2>
      <p>{description}</p>
      {onRetry ? (
        <button className="state-action" onClick={onRetry} type="button">
          Coba lagi
        </button>
      ) : null}
    </section>
  );
}
