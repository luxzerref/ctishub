type SectionHeroProps = {
  eyebrow: string;
  title: string;
  description: string;
  tagline?: readonly [string, string];
  className?: string;
  titleId?: string;
};

/** Shared visual language for workspace section headings, with no data fetching. */
export function SectionHero({
  eyebrow,
  title,
  description,
  tagline = ["DATA FIRST.", "SCOPE RESPECTED."],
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
      <div aria-hidden="true" className="hero-slogan">
        {tagline[0]}<br />{tagline[1]}
      </div>
    </section>
  );
}
