import type { IconName } from "@/components/ui/icon";

export type NavigationHref =
  | "/dashboard"
  | "/dashboard/internal"
  | "/stakeholders"
  | "/activities"
  | "/calendar"
  | "/documents"
  | "/finance"
  | "/infrastructure"
  | "/reports"
  | "/admin";

export type BreadcrumbItem = {
  label: string;
  href?: NavigationHref;
  current: boolean;
};

export type NavigationPermission =
  | "dashboard:read"
  | "stakeholders:read"
  | "activities:read"
  | "documents:read"
  | "finance:read"
  | "infrastructure:read"
  | "reports:read"
  | "administration:read";

export type NavigationItem = {
  label: string;
  href: NavigationHref;
  icon: IconName;
  requiredPermission: NavigationPermission;
};

export type NavigationGroup = {
  label: string;
  items: NavigationItem[];
};

export const navigationGroups: NavigationGroup[] = [
  {
    label: "DASHBOARD",
    items: [
      { label: "Progress Implementasi", href: "/dashboard", icon: "chart", requiredPermission: "dashboard:read" },
      { label: "Internal Tim", href: "/dashboard/internal", icon: "layers", requiredPermission: "dashboard:read" },
    ],
  },
  {
    label: "WORKSPACE",
    items: [
      { label: "Stakeholder", href: "/stakeholders", icon: "users", requiredPermission: "stakeholders:read" },
      { label: "Kegiatan & Tim", href: "/activities", icon: "grid", requiredPermission: "activities:read" },
      { label: "Kalender", href: "/calendar", icon: "activity", requiredPermission: "activities:read" },
      { label: "Dokumen & NDA", href: "/documents", icon: "file", requiredPermission: "documents:read" },
    ],
  },
  {
    label: "OPERATIONS",
    items: [
      { label: "Keuangan & Dinas", href: "/finance", icon: "chart", requiredPermission: "finance:read" },
      {
        label: "Aset & Infrastruktur",
        href: "/infrastructure",
        icon: "shield",
        requiredPermission: "infrastructure:read",
      },
      { label: "Pelaporan", href: "/reports", icon: "file", requiredPermission: "reports:read" },
      { label: "Administrasi", href: "/admin", icon: "settings", requiredPermission: "administration:read" },
    ],
  },
];

export function filterNavigationGroups(
  groups: readonly NavigationGroup[],
  grantedPermissions: ReadonlySet<NavigationPermission>,
): NavigationGroup[] {
  return groups
    .map((group) => ({
      ...group,
      items: group.items.filter(({ requiredPermission }) => grantedPermissions.has(requiredPermission)),
    }))
    .filter(({ items }) => items.length > 0);
}

export function getActiveNavigationHref(pathname: string): NavigationHref | undefined {
  const currentPath = pathname === "/" ? "/dashboard" : pathname;
  const navigationItems = navigationGroups.flatMap((group) => group.items);
  // Prefer the exact match and the most specific nested route.
  // Otherwise /dashboard would swallow /dashboard/internal.
  const activeItem = navigationItems.find(({ href }) => currentPath === href) ??
    [...navigationItems]
      .sort((left, right) => right.href.length - left.href.length)
      .find(({ href }) => currentPath.startsWith(`${href}/`));

  if (activeItem) {
    return activeItem.href;
  }

  return currentPath === "/tasks" ? "/activities" : undefined;
}

export function getBreadcrumbItems(pathname: string): BreadcrumbItem[] {
  const currentPath = pathname === "/" ? "/dashboard" : pathname;
  const activeHref = getActiveNavigationHref(pathname);
  const activeItem = navigationGroups.flatMap((group) => group.items).find(({ href }) => href === activeHref);

  if (!activeItem) {
    return [{ label: "Halaman", current: true }];
  }

  if (currentPath === activeItem.href) {
    return [{ label: activeItem.label, current: true }];
  }

  return [
    { label: activeItem.label, href: activeItem.href, current: false },
    { label: "Detail", current: true },
  ];
}
