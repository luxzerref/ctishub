import type { IconName } from "@/components/ui/icon";

export type NavigationHref =
  | "/dashboard"
  | "/stakeholders"
  | "/activities"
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

type NavigationItem = {
  label: string;
  href: NavigationHref;
  icon: IconName;
};

type NavigationGroup = {
  label: string;
  items: NavigationItem[];
};

export const navigationGroups: NavigationGroup[] = [
  {
    label: "WORKSPACE",
    items: [
      { label: "Dashboard", href: "/dashboard", icon: "house" },
      { label: "Stakeholder", href: "/stakeholders", icon: "users" },
      { label: "Kegiatan & Tim", href: "/activities", icon: "grid" },
      { label: "Dokumen & NDA", href: "/documents", icon: "file" },
    ],
  },
  {
    label: "OPERATIONS",
    items: [
      { label: "Keuangan & Dinas", href: "/finance", icon: "chart" },
      { label: "Aset & Infrastruktur", href: "/infrastructure", icon: "shield" },
      { label: "Pelaporan", href: "/reports", icon: "file" },
      { label: "Administrasi", href: "/admin", icon: "settings" },
    ],
  },
];

export function getActiveNavigationHref(pathname: string): NavigationHref | undefined {
  const currentPath = pathname === "/" ? "/dashboard" : pathname;
  const navigationItems = navigationGroups.flatMap((group) => group.items);
  const activeItem = navigationItems.find(
    ({ href }) => currentPath === href || currentPath.startsWith(`${href}/`),
  );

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
