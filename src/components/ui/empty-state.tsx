type EmptyStateProps = {
  title: string;
  description: string;
  action?: {
    label: string;
    onClick: () => void;
  };
};

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <section aria-live="polite" className="ui-state empty-state" role="status">
      <h2>{title}</h2>
      <p>{description}</p>
      {action ? (
        <button className="state-action" onClick={action.onClick} type="button">
          {action.label}
        </button>
      ) : null}
    </section>
  );
}
