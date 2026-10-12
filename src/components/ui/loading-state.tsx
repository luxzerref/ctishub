type LoadingStateProps = {
  label?: string;
  lines?: 1 | 2 | 3 | 4 | 5 | 6;
};

export function LoadingState({ label = "Memuat konten", lines = 3 }: LoadingStateProps) {
  return (
    <section aria-busy="true" aria-label={label} aria-live="polite" className="ui-state loading-state" role="status">
      <span aria-hidden="true" className="state-skeleton state-skeleton-heading" />
      <div aria-hidden="true" className="state-skeleton-list">
        {Array.from({ length: lines }, (_, index) => (
          <span className="state-skeleton" key={index} />
        ))}
      </div>
    </section>
  );
}
