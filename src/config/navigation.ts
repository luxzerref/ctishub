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
