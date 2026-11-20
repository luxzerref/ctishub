import { SectionHero } from "@/components/layout/section-hero";

export function ModulePlaceholder({ title, description }: { title: string; description: string }) {
  return <SectionHero eyebrow="CTIS MODULE" title={title} description={description} titleId="module-placeholder-title" />;
}
