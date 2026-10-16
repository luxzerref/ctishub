export type VmAssetDto = {
  id: string;
  assetCode: string;
  name: string;
  hostname: string | null;
  ipAddress: string | null;
  username: string | null;
  operatingSystem: string | null;
  hypervisor: string | null;
  environment: string | null;
  vCPU: number | null;
  ramGB: string | number | null;
  storageGB: string | number | null;
  status: string;
  notes: string | null;
  location: string | null;
  owner: string | null;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
};

export type VmCredentialDto = {
  id: string;
  label: string;
  username: string | null;
  createdAt: string;
  updatedAt: string;
};

export type VmAssetListResponse = {
  data: VmAssetDto[];
  next_cursor: string | null;
};

export function formatVmDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat("id-ID", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Jakarta",
      }).format(date);
}

export function vmStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    running: "Running",
    active: "Aktif",
    maintenance: "Maintenance",
    stopped: "Stopped",
    archived: "Arsip",
  };
  return labels[status.toLowerCase()] ?? status;
}

export function vmStatusClass(status: string): string {
  const normalized = status.toLowerCase();
  if (normalized === "running" || normalized === "active") return "running";
  if (normalized === "maintenance") return "maintenance";
  if (normalized === "stopped") return "stopped";
  return "unknown";
}
