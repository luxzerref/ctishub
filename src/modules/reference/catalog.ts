// Shared, browser-safe reference categories. No database or server imports here.
export const referenceCategories = [
  { code: "organization_type", label: "Jenis Organisasi", permission: "stakeholders:read" },
  { code: "ownership_type", label: "Kepemilikan", permission: "stakeholders:read" },
  { code: "industry_subsector", label: "Subsektor Kegiatan", permission: "stakeholders:read" },
  { code: "sector_supervisor", label: "Pembina Sektor", permission: "stakeholders:read" },
  { code: "ctis_label", label: "Labeling CTIS", permission: "stakeholders:read" },
  { code: "activity_type", label: "Jenis Kegiatan", permission: "activities:read" },
  { code: "vm_environment", label: "Lingkungan VM", permission: "vm-assets:read" },
  { code: "vm_operating_system", label: "Sistem Operasi VM", permission: "vm-assets:read" },
  { code: "vm_hypervisor", label: "Hypervisor", permission: "vm-assets:read" },
] as const;

export type ReferenceCategory = (typeof referenceCategories)[number]["code"];

// Display friendly names for managed codes; preserve legacy free-text values.
export function displayReferenceValue(
  code: string | null | undefined,
  options: readonly { code: string; label: string }[],
  fallback = "—",
): string {
  if (!code) return fallback;
  return options.find((option) => option.code === code)?.label ?? code;
}

/** Fixed CTIS taxonomy IDs are not renamable or deletable via generic CRUD. */
export function isProtectedReferenceOption(category: ReferenceCategory, code: string): boolean {
  if (category === "organization_type") return code === "organization" || /^ORG00[1-9]$/.test(code);
  if (category === "ownership_type") return /^OWN00[1-9]$/.test(code);
  return false;
}
