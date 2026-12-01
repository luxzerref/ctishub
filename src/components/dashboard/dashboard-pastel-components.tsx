import { Icon, type IconName } from "@/components/ui/icon";
import type { DashboardCategoryVisual } from "@/components/dashboard/dashboard-category-visual";

const numberFormat = new Intl.NumberFormat("id-ID");

/**
 * Reusable dashboard primitives; typography and pastel colors are controlled
 * by the shared theme tokens in globals.css, not per-chart magic values.
 */
export function DashboardPastelPanelHeading({
  id, title, description, icon,
}: {
  id: string;
  title: string;
  description: string;
  icon: IconName;
}) {
  return (
    <div className="panel-head dashboard-pastel-panel-head">
      <div className="panel-head-left">
        <span className="dashboard-pastel-heading-icon">
          <Icon name={icon} />
        </span>
        <div>
          <h2 id={id}>{title}</h2>
          <p>{description}</p>
        </div>
      </div>
    </div>
  );
}

export function DashboardPastelBar({
  name, count, maximum, visual, unit = "stakeholder",
}: {
  name: string;
  count: number;
  maximum: number;
  visual: DashboardCategoryVisual;
  unit?: string;
}) {
  const fraction = maximum > 0 ? Math.min(100, Math.max(0, count / maximum * 100)) : 0;
  return (
    <li className={`dashboard-pastel-bar-row dashboard-sector-tone-${visual.tone}`}>
      <span className="dashboard-pastel-bar-name">
        <span aria-hidden="true" className="dashboard-pastel-bar-icon">
          <Icon name={visual.icon} />
        </span>
        <span>{name}</span>
      </span>
      <span
        aria-label={`${name}: ${numberFormat.format(count)} ${unit}`}
        className="dashboard-pastel-bar-track" role="img"
      >
        <i style={{ width: `${fraction}%` }} />
      </span>
      <strong>{numberFormat.format(count)}</strong>
    </li>
  );
}
