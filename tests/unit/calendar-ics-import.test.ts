import { describe, expect, it } from "vitest";
import { parseCalendarIcs, maxIcsBytes, maxIcsEvents } from "@/modules/activities/ics-import";
import { activityCoversJakartaDate } from "@/modules/activities/time";

function calendar(...events: string[]) {
  return new TextEncoder().encode(["BEGIN:VCALENDAR", "VERSION:2.0", ...events, "END:VCALENDAR"].join("\r\n"));
}
function event(uid: string, ...props: string[]) {
  return ["BEGIN:VEVENT", "UID:" + uid, ...props, "END:VEVENT"].join("\r\n");
}
describe("Calendar ICS import", () => {
  it("reads UTC, folded text and escaped characters without fetching resources", () => {
    const [row] = parseCalendarIcs(calendar(event("test-1", "SUMMARY:Rapat\\, CTIS", "DESCRIPTION:Baris 1\\nBaris 2", "DTSTART:20261209T020000Z", "DTEND:20261209T030000Z", "LOCATION:Ruang", "  rapat", "ATTACH:https://example.invalid/file")));
    expect(row).toMatchObject({ title: "Rapat, CTIS", starts_at: "2026-12-09T02:00:00.000Z", ends_at: "2026-12-09T03:00:00.000Z", description: "Baris 1\nBaris 2", location: "Ruang rapat", status: "ready" });
  });
  it("uses WIB for floating time and interprets an IANA timezone", () => {
    const rows = parseCalendarIcs(calendar(
      event("one", "SUMMARY:Rapat", "DTSTART:20261209T090015"),
      event("two", "SUMMARY:Agenda", "DTSTART;TZID=Asia/Makassar:20261209T090000"),
    ));
    expect(rows[0].starts_at).toBe("2026-12-09T02:00:15.000Z");
    expect(rows[0].ends_at).toBeNull();
    expect(rows[1].starts_at).toBe("2026-12-09T01:00:00.000Z");
  });
  it("retains exclusive all-day bounds, including the implicit one-day end", () => {
    const [row] = parseCalendarIcs(calendar(event("all-day", "SUMMARY:Agenda", "DTSTART;VALUE=DATE:20261209")));
    expect(row).toMatchObject({ all_day: true, starts_at: "2026-12-08T17:00:00.000Z", ends_at: "2026-12-09T17:00:00.000Z" });
    expect(activityCoversJakartaDate(row.starts_at!, row.ends_at, "2026-12-09")).toBe(true);
    expect(activityCoversJakartaDate(row.starts_at!, row.ends_at, "2026-12-10")).toBe(false);
  });
  it("flags invalid dates, unknown zones, recurrence, duration and cancelled events", () => {
    const rows = parseCalendarIcs(calendar(
      event("a", "SUMMARY:Invalid", "DTSTART:20260230T010000Z"),
      event("b", "SUMMARY:Zone", "DTSTART;TZID=Unknown/Zone:20261209T090000"),
      event("c", "SUMMARY:Series", "DTSTART:20261209T020000Z", "RRULE:FREQ=DAILY"),
      event("d", "SUMMARY:Duration", "DTSTART:20261209T020000Z", "DURATION:PT1H"),
      event("e", "SUMMARY:Cancelled", "DTSTART:20261209T020000Z", "STATUS:CANCELLED"),
      event("f", "SUMMARY:Ambiguous", "DTSTART;TZID=America/New_York:20261101T013000"),
    ));
    expect(rows.every(row => row.status === "invalid")).toBe(true);
  });
  it("does not silently import recurring exceptions or repeated UID", () => {
    const rows = parseCalendarIcs(calendar(
      event("same", "SUMMARY:Master", "DTSTART:20261209T020000Z"),
      event("same", "SUMMARY:Override", "DTSTART:20261210T020000Z", "RECURRENCE-ID:20261209T020000Z"),
    ));
    expect(rows.map(row => row.status)).toEqual(["invalid", "invalid"]);
    expect(rows[0].code).toBe(rows[1].code);
  });
  it("flags same title and start with a different UID and creates stable identities", () => {
    const row = event("uid", "SUMMARY:Agenda", "DTSTART:20261209T020000Z");
    const [first, second] = parseCalendarIcs(calendar(row, event("different", "SUMMARY:agenda", "DTSTART:20261209T020000Z")));
    expect(first.status).toBe("ready");
    expect(second.status).toBe("duplicate");
    expect(parseCalendarIcs(calendar(row))[0].code).toBe(first.code);
  });
  it("accepts a 174-event historical file without inventing hours", () => {
    const rows = parseCalendarIcs(calendar(...Array.from({ length: 174 }, (_, i) => event("history-" + i, "SUMMARY:Kegiatan " + i, "DTSTART;VALUE=DATE:20240212", "DTEND;VALUE=DATE:20240213"))));
    expect(rows).toHaveLength(174);
    expect(rows.every(row => row.status === "ready" && row.all_day)).toBe(true);
  });
  it("rejects incomplete files and bounds file/event sizes", () => {
    expect(() => parseCalendarIcs(new TextEncoder().encode("not calendar"))).toThrow();
    expect(() => parseCalendarIcs(new Uint8Array(maxIcsBytes + 1))).toThrow();
    expect(() => parseCalendarIcs(calendar(...Array.from({ length: maxIcsEvents + 1 }, (_, i) => event(String(i), "SUMMARY:Event", "DTSTART:20261209T020000Z"))))).toThrow();
  });
});
