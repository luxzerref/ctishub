export const stakeholderStatuses = ["active", "expired", "in_progress", "queued", "interested"] as const;
export type StakeholderStatus = (typeof stakeholderStatuses)[number];
export const unassignedSectorFilter = "__unassigned__";
