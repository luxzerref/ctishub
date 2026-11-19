// Shared, browser-safe reference categories. No database or server imports here.
export const referenceCategories = [
  { code: "organization_type", label: "Jenis Organisasi", permission: "stakeholders:read" },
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

/** The legacy fallback in Prisma Stakeholder.stakeholderType uses this code. */
export function isProtectedReferenceOption(category: ReferenceCategory, code: string): boolean {
  return category === "organization_type" && code === "organization";
}
