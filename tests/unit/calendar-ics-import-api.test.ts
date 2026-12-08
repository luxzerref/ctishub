import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  ctisActivity: { findMany: vi.fn() },
  referenceOption: { findMany: vi.fn() },
  auditLog: { create: vi.fn() },
  $queryRaw: vi.fn(),
  $transaction: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/modules/auth/authorization", () => ({
  requireServerPermission: vi.fn(),
  assertUserPermission: vi.fn(),
  UserPermissionDeniedError: class extends Error {},
}));
vi.mock("@/modules/admin/reference-options", () => ({ referenceCodeIsSelectable: vi.fn() }));
vi.mock("@/modules/activities/mutations", () => ({
  createActivity: vi.fn(),
  parseActivityMutation: vi.fn((value: unknown) => value),
  ActivityMutationError: class extends Error {},
}));

import { requireServerPermission, assertUserPermission } from "@/modules/auth/authorization";
import { referenceCodeIsSelectable } from "@/modules/admin/reference-options";
import { createActivity, parseActivityMutation } from "@/modules/activities/mutations";
import { POST } from "@/app/api/v1/activities/calendar/import/route";
import { calendarImportPermissions } from "@/modules/activities/ics-import-service";

const file = [
  "BEGIN:VCALENDAR", "VERSION:2.0",
  "BEGIN:VEVENT", "UID:agenda-a", "SUMMARY:Koordinasi", "DTSTART:20261209T020000Z", "END:VEVENT",
  "BEGIN:VEVENT", "UID:agenda-b", "SUMMARY:Asistensi", "DTSTART:20261210T030000Z", "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n");
function request(mode = "preview", token?: string, selected = "1", text = file, type = "BIMTEK", status = "SCHEDULED") {
  const form = new FormData();
  form.set("file", new Blob([text], { type: "text/calendar" }), "calendar.ics");
  if (token) form.set("preview_token", token);
  form.set("selected", JSON.stringify(selected.split(",").map(row => ({ row: Number(row), activity_type: type, status }))));
  return new Request("http://localhost/api/v1/activities/calendar/import?mode=" + mode, { method: "POST", body: form });
}
async function previewToken() {
  const response = await POST(request());
  expect(response.status).toBe(200);
  return (await response.json()).data.preview_token as string;
}
describe("Calendar ICS import API", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("NEXTAUTH_SECRET", "test-only-calendar-preview-signing-secret");
    vi.stubEnv("CTIS_IMPORT_WRITES_ENABLED", "true");
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor: {
      id: "actor-1", email: "actor@example.invalid", fullName: "Operator", permissions: new Set(calendarImportPermissions),
    } });
    vi.mocked(referenceCodeIsSelectable).mockResolvedValue(true);
    db.ctisActivity.findMany.mockResolvedValue([]);
    db.referenceOption.findMany.mockResolvedValue([{ code: "BIMTEK", label: "Bimbingan Teknis" }, { code: "ASISTENSI", label: "Asistensi" }, { code: "LAINNYA", label: "Lainnya" }]);
    db.$transaction.mockImplementation(async (operation: (tx: typeof db) => Promise<unknown>) => operation(db));
    vi.mocked(createActivity).mockResolvedValue("activity-1");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("requires create and import permissions in addition to read", async () => {
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor: {
      id: "actor-1", email: "actor@example.invalid", fullName: "Operator", permissions: new Set(["activities:read"]),
    } });
    expect((await POST(request())).status).toBe(403);
    expect(db.ctisActivity.findMany).not.toHaveBeenCalled();
  });
  it("previews without writes and only commits selected validated rows", async () => {
    const token = await previewToken();
    expect(createActivity).not.toHaveBeenCalled();
    expect(db.$transaction).not.toHaveBeenCalled();
    const response = await POST(request("commit", token, "2"));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ data: { created: 1, first_starts_at: "2026-12-10T03:00:00.000Z" } });
    expect(assertUserPermission).toHaveBeenCalledTimes(3);
    expect(createActivity).toHaveBeenCalledTimes(1);
    expect(parseActivityMutation).toHaveBeenCalledWith(expect.objectContaining({ title: "Asistensi", activity_type: "BIMTEK", status: "SCHEDULED", stakeholder_ids: [] }));
    expect(db.auditLog.create).toHaveBeenCalledTimes(1);
  });
  it("returns the active canonical Master Data code for an explicit file category", async () => {
    db.referenceOption.findMany.mockResolvedValue([{ code: "GIAT_001", label: "Bimbingan Teknis", importAlias: "BIMTEK" }]);
    const classified = file.replace("SUMMARY:Koordinasi", "SUMMARY:Agenda tanpa kata kunci\r\nCATEGORIES:Bimbingan Teknis\r\nX-CTIS-ACTIVITY-TYPE:BIMTEK");
    const response = await POST(request("preview", undefined, "1", classified));
    expect(response.status).toBe(200);
    const { data } = await response.json();
    expect(data.rows[0]).toMatchObject({ status: "ready", suggested_activity_type: "GIAT_001" });
    expect(data.rows[1].suggested_activity_type).toBeNull();
    expect(db.referenceOption.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { category: "activity_type", isActive: true } }));
    expect(createActivity).not.toHaveBeenCalled();
  });
  it("rejects a missing preview or changed file", async () => {
    expect((await POST(request("commit"))).status).toBe(409);
    const token = await previewToken();
    expect((await POST(request("commit", token, "1", file.replace("Koordinasi", "Changed")))).status).toBe(409);
    expect(createActivity).not.toHaveBeenCalled();
  });
  it("marks existing agendas as duplicate, including archived matches", async () => {
    db.ctisActivity.findMany.mockResolvedValue([{ importCode: null, title: "Koordinasi", startsAt: new Date("2026-12-09T02:00:00Z") }]);
    const response = await POST(request());
    const { data } = await response.json();
    expect(data.rows[0].status).toBe("duplicate");
    expect(data.rows[1].status).toBe("ready");
    expect((await POST(request("commit", data.preview_token, "1"))).status).toBe(422);
    expect(createActivity).not.toHaveBeenCalled();
  });
  it("requires a fresh preview when duplicates appear concurrently", async () => {
    const token = await previewToken();
    db.ctisActivity.findMany.mockResolvedValue([{ importCode: null, title: "Koordinasi", startsAt: new Date("2026-12-09T02:00:00Z") }]);
    expect((await POST(request("commit", token, "1"))).status).toBe(409);
    expect(createActivity).not.toHaveBeenCalled();
  });
  it("accepts a user-selected historical status and type without treating past dates as completed", async () => {
    const token = await previewToken();
    expect((await POST(request("commit", token, "1", file, "ASISTENSI", "COMPLETED"))).status).toBe(200);
    expect(parseActivityMutation).toHaveBeenCalledWith(expect.objectContaining({ activity_type: "ASISTENSI", status: "COMPLETED" }));
  });
  it("detects a possible same-day duplicate against a timed existing activity", async () => {
    const allDay = file.replace("SUMMARY:Koordinasi", "SUMMARY:Bimtek CTIS PT Contoh (Daring)").replace("DTSTART:20261209T020000Z", "DTSTART;VALUE=DATE:20261209");
    db.ctisActivity.findMany.mockResolvedValue([{ importCode: null, title: "Bimbingan Teknis pada PT. Contoh", startsAt: new Date("2026-12-09T02:00:00Z") }]);
    const response = await POST(request("preview", undefined, "1", allDay));
    expect((await response.json()).data.rows[0].status).toBe("duplicate");
    expect(createActivity).not.toHaveBeenCalled();
  });
  it("honors disabled import writes even with a valid preview", async () => {
    const token = await previewToken();
    vi.stubEnv("CTIS_IMPORT_WRITES_ENABLED", "false");
    expect((await POST(request("commit", token))).status).toBe(503);
    expect(db.$transaction).not.toHaveBeenCalled();
  });
  it("rejects inactive activity types", async () => {
    const token = await previewToken();
    vi.mocked(referenceCodeIsSelectable).mockResolvedValue(false);
    expect((await POST(request("commit", token))).status).toBe(400);
    expect(createActivity).not.toHaveBeenCalled();
  });
});
