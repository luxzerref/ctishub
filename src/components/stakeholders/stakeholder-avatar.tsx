import { getStakeholderMonogram } from "@/modules/stakeholders/display";

export function StakeholderAvatar({ name, large = false }: { name: string; large?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={large ? "stakeholder-avatar stakeholder-avatar-large" : "stakeholder-avatar"}
    >
      {getStakeholderMonogram(name)}
    </span>
  );
}
