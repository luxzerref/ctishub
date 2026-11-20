import { SectionHero } from "@/components/layout/section-hero";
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
  return (
    <>
      <SectionHero eyebrow="CTIS MODULE" title={title} description={description} titleId="coming-soon-title" />
      <section aria-label="Status pengembangan modul" className="coming-soon-panel panel">
        <span aria-hidden="true" className="coming-soon-icon"><Icon name={icon} /></span>
        <h2>Dalam pengembangan</h2>
        <p className="coming-soon-message" role="status">Fitur ini belum tersedia pada versi saat ini.</p>
      </section>
    </>
  );
}
