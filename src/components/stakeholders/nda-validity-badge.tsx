import { ndaValidityLabels, type NdaValidityFilter } from "@/modules/stakeholders/nda-reminders";

export function NdaValidityBadge({ status, days, count }: { status: NdaValidityFilter; days?: number | null; count?: number }) {
  return <span className={"nda-validity-badge nda-validity-" + status}>
    {ndaValidityLabels[status]}{status === "expiring" && days != null ? " · " + days + " hari" : ""}
    {count !== undefined && count > 1 ? " (" + count + ")" : ""}
  </span>;
}
