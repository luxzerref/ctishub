export function ModulePlaceholder({ title, description }: { title: string; description: string }) {
  return (
    <section aria-labelledby="module-placeholder-title" className="section-heading">
      <div>
        <div className="eyebrow">
          <span>{"//"}</span> CTIS MODULE
        </div>
        <h1 id="module-placeholder-title">{title}</h1>
        <p>{description}</p>
      </div>
    </section>
  );
}
