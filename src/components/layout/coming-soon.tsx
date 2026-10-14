import type { IconName } from "@/components/ui/icon";
import { Icon } from "@/components/ui/icon";

export function ComingSoon({
  title,
  description,
  icon,
}: {
  title: string;
  description: string;
  icon: IconName;
}) {
  const titleId = "coming-soon-title";

  return (
    <section aria-labelledby={titleId} className="coming-soon-panel panel">
      <span aria-hidden="true" className="coming-soon-icon"><Icon name={icon} /></span>
      <p className="eyebrow"><span>{"//"}</span> CTIS MODULE</p>
      <h1 id={titleId}>{title}</h1>
      <p>{description}</p>
      <p className="coming-soon-message" role="status">Fitur sedang dalam pengembangan</p>
    </section>
  );
}
