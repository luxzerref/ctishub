type SectionHeroProps = {
  eyebrow: string;
  title: string;
  description: string;
  /** @deprecated Slogans are no longer displayed in the workspace header. */
  tagline?: readonly [string, string];
  className?: string;
  titleId?: string;
};

/** Shared visual language for workspace section headings, with no data fetching. */
export function SectionHero({
  eyebrow,
  title,
  description,
  className = "",
  titleId,
}: SectionHeroProps) {
  return (
    <section className={`hero section-hero${className ? ` ${className}` : ""}`}>
      <div className="hero-copy">
        <div className="eyebrow"><span aria-hidden="true">{"//"}</span> {eyebrow}</div>
        <h1 id={titleId}>{title}</h1>
        <p>{description}</p>
      </div>
    </section>
  );
}
