import { describe, expect, it } from "vitest";

import {
  filterNavigationGroups,
  getActiveNavigationHref,
  getBreadcrumbItems,
  navigationGroups,
  type NavigationPermission,
} from "@/config/navigation";

describe("main navigation", () => {
  it("shows two dedicated dashboard entries without removing existing modules", () => {
    expect(navigationGroups.flatMap((group) => group.items.map((item) => item.href))).toEqual([
      "/dashboard",
      "/dashboard/internal",
      "/stakeholders",
      "/activities",
      "/calendar",
      "/documents",
      "/finance",
      "/infrastructure",
      "/reports",
      "/admin",
    ]);
  });

  it("keeps Stakeholder as a single direct link", () => {
    const stakeholderItems = navigationGroups
      .flatMap((group) => group.items)
      .filter((item) => item.label === "Stakeholder");

    expect(stakeholderItems).toHaveLength(1);
    expect(stakeholderItems[0]).toMatchObject({ href: "/stakeholders", label: "Stakeholder" });
  });

  it("filters navigation by explicit permission grants without inventing role policy", () => {
    const grants = new Set<NavigationPermission>(["stakeholders:read", "reports:read"]);

    expect(filterNavigationGroups(navigationGroups, grants)).toEqual([
      {
        label: "WORKSPACE",
        items: [expect.objectContaining({ href: "/stakeholders", requiredPermission: "stakeholders:read" })],
      },
      {
        label: "OPERATIONS",
        items: [expect.objectContaining({ href: "/reports", requiredPermission: "reports:read" })],
      },
    ]);
  });

  it("returns no navigation when no permissions are granted", () => {
    expect(filterNavigationGroups(navigationGroups, new Set())).toEqual([]);
  });

  it("selects the current route, including the dashboard root and nested module routes", () => {
    expect(getActiveNavigationHref("/")).toBe("/dashboard");
    expect(getActiveNavigationHref("/dashboard")).toBe("/dashboard");
    expect(getActiveNavigationHref("/dashboard/internal")).toBe("/dashboard/internal");
    expect(getActiveNavigationHref("/dashboard/internal/history")).toBe("/dashboard/internal");
    expect(getActiveNavigationHref("/stakeholders/example-id")).toBe("/stakeholders");
    expect(getActiveNavigationHref("/activities/calendar")).toBe("/activities");
    expect(getActiveNavigationHref("/tasks")).toBe("/activities");
    expect(getActiveNavigationHref("/unmapped")).toBeUndefined();
  });

  it("uses configured labels and a generic fallback for nested breadcrumb routes", () => {
    expect(getBreadcrumbItems("/")).toEqual([{ label: "Progress Implementasi", current: true }]);
    expect(getBreadcrumbItems("/dashboard/internal")).toEqual([{ label: "Internal Tim", current: true }]);
    expect(getBreadcrumbItems("/stakeholders/123")).toEqual([
      { label: "Stakeholder", href: "/stakeholders", current: false },
      { label: "Detail", current: true },
    ]);
    expect(getBreadcrumbItems("/unmapped")).toEqual([{ label: "Halaman", current: true }]);
  });
});
