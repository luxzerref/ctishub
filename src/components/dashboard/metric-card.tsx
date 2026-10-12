import { Icon } from "@/components/ui/icon";

type MetricCardProps = {
  icon: "chart" | "layers" | "target" | "users";
  label: string;
  tone: "cyan" | "mint" | "pink" | "purple";
};

export function MetricCard({ icon, label, tone }: MetricCardProps) {
  return (
    <article className="kpi-card">
      <span className={`kpi-icon${tone === "purple" ? "" : ` ${tone}`}`}>
        <Icon name={icon} />
      </span>
      <div className="kpi-text">
        <span className="kpi-label">{label}</span>
        <div className="kpi-value-row">
          <strong className="kpi-value">—</strong>
          <span className={`kpi-trend${tone === "cyan" ? " cyan" : ""}`}>
            PREVIEW
            <small>Menunggu API</small>
          </span>
        </div>
      </div>
      <span className="mini-bars" aria-hidden="true">
        {[12, 19, 14, 25, 18].map((height) => (
          <i key={height} style={{ height }} />
        ))}
      </span>
    </article>
  );
}
