import { describe, expect, it } from "vitest";

import { jakartaToday, ndaExpiryReminder } from "@/modules/stakeholders/nda-reminders";

describe("Formal NDA expiry notifications (WIB calendar days)", () => {
  it("uses Indonesia's UTC+7 calendar date when UTC is still the prior day", () => {
    expect(jakartaToday(new Date("2026-11-24T18:30:00Z"))).toBe("2026-11-25");
  });
  it("distinguishes overdue, today, near-term and out-of-range expiry", () => {
    const now = new Date("2026-11-24T03:00:00Z");
    expect(ndaExpiryReminder("2026-11-23T00:00:00Z", now)).toMatchObject({
      level: "expired", days: -1,
    });
    expect(ndaExpiryReminder("2026-11-24", now)).toMatchObject({ level: "soon", days: 0 });
    expect(ndaExpiryReminder("2026-12-01", now)).toMatchObject({ level: "soon", days: 7 });
    expect(ndaExpiryReminder("2026-12-24", now)).toMatchObject({ level: "soon", days: 30 });
    expect(ndaExpiryReminder("2026-12-25", now)).toBeNull();
  });
  it("does not infer expiry from absent or invalid formal NDA dates", () => {
    expect(ndaExpiryReminder(null)).toBeNull();
    expect(ndaExpiryReminder("none")).toBeNull();
  });
});
