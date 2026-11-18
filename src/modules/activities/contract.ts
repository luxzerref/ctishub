export const activityTypes = [
  "BIMTEK",
  "RAPAT_KOORDINASI",
  "ASISTENSI",
  "ONBOARDING",
  "EVALUASI",
  "SOSIALISASI",
  "LAINNYA",
] as const;

export const activityMethods = ["ONLINE", "OFFLINE", "HYBRID"] as const;
export const activityStatuses = ["SCHEDULED", "ONGOING", "COMPLETED", "CANCELLED"] as const;

// Activity type codes are administered through the reference catalog; keep the built-in list for legacy labels.
export type ActivityType = string;
export type ActivityMethod = (typeof activityMethods)[number];
export type ActivityStatus = (typeof activityStatuses)[number];

export const activityTypeLabels: Record<ActivityType, string> = {
  BIMTEK: "Bimbingan Teknis",
  RAPAT_KOORDINASI: "Rapat Koordinasi",
  ASISTENSI: "Asistensi",
  ONBOARDING: "Onboarding",
  EVALUASI: "Evaluasi",
  SOSIALISASI: "Sosialisasi",
  LAINNYA: "Lainnya",
};

export const activityStatusLabels: Record<ActivityStatus, string> = {
  SCHEDULED: "Terjadwal",
  ONGOING: "Berlangsung",
  COMPLETED: "Selesai",
  CANCELLED: "Dibatalkan",
};

export const activityMethodLabels: Record<ActivityMethod, string> = {
  ONLINE: "Online",
  OFFLINE: "Offline",
  HYBRID: "Hybrid",
};
