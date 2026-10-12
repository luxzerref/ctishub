import { describe, expect, it } from "vitest";

import { getActiveNavigationHref, getBreadcrumbItems, navigationGroups } from "@/config/navigation";

describe("main navigation", () => {
  it("matches the eight top-level routes from the information architecture", () => {
    expect(navigationGroups.flatMap((group) => group.items.map((item) => item.href))).toEqual([
      "/dashboard",
      "/stakeholders",
      "/activities",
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

    expect(stakeholderItems).toEqual([
      { label: "Stakeholder", href: "/stakeholders", icon: "users" },
    ]);
  });

  it("selects the current route, including the dashboard root and nested module routes", () => {
    expect(getActiveNavigationHref("/")).toBe("/dashboard");
    expect(getActiveNavigationHref("/dashboard")).toBe("/dashboard");
    expect(getActiveNavigationHref("/stakeholders/example-id")).toBe("/stakeholders");
    expect(getActiveNavigationHref("/activities/calendar")).toBe("/activities");
    expect(getActiveNavigationHref("/tasks")).toBe("/activities");
    expect(getActiveNavigationHref("/unmapped")).toBeUndefined();
  });

  it("uses configured labels and a generic fallback for nested breadcrumb routes", () => {
    expect(getBreadcrumbItems("/")).toEqual([{ label: "Dashboard", current: true }]);
    expect(getBreadcrumbItems("/stakeholders/123")).toEqual([
      { label: "Stakeholder", href: "/stakeholders", current: false },
      { label: "Detail", current: true },
    ]);
    expect(getBreadcrumbItems("/unmapped")).toEqual([{ label: "Halaman", current: true }]);
  });
});
