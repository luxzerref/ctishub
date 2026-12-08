import type { Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { assertUserPermission } from "@/modules/auth/authorization";
import { referenceCodeIsSelectable } from "@/modules/admin/reference-options";
import { createActivity, parseActivityMutation } from "@/modules/activities/mutations";
import { IcsImportError, type IcsCandidate } from "@/modules/activities/ics-import";
import { createImportPreviewTicket, assertImportPreviewTicket } from "@/modules/admin/import/preview-ticket";

type Client = Pick<Prisma.TransactionClient, "ctisActivity" | "$queryRaw">;
export const calendarImportPermissions = ["activities:read", "activities:create", "activities:import"] as const;

async function inspect(client: Client, rows: IcsCandidate[], type: string): Promise<IcsCandidate[]> {
  if (!/^[A-Z][A-Z0-9_]{1,63}$/.test(type) ||
      !await referenceCodeIsSelectable(client, "activity_type", type)) {
    throw new IcsImportError(400, "INVALID_ACTIVITY_TYPE", "Pilih jenis kegiatan yang masih aktif.");
  }
  const ready = rows.filter(row => row.status === "ready");
  if (!ready.length) return rows;
  const existing = await client.ctisActivity.findMany({
    where: { OR: [
      { importCode: { in: ready.map(row => row.code!) } },
      ...ready.map(row => ({
        title: { equals: row.title, mode: "insensitive" as const },
        startsAt: new Date(row.starts_at!),
      })),
    ] },
    select: { importCode: true, title: true, startsAt: true },
  });
  const codes = new Set(existing.map(item => item.importCode));
  const natural = new Set(existing.map(item => item.title.toLowerCase() + "\0" + item.startsAt.toISOString()));
  return rows.map(row => {
    if (row.status === "ready" && (codes.has(row.code) || natural.has(row.title.toLowerCase() + "\0" + row.starts_at))) {
      return { ...row, status: "duplicate" as const, message: "Agenda sudah ada, termasuk arsip; data lama tidak ditimpa." };
    }
    return row;
  });
}
function ticketBytes(bytes: Buffer, type: string, rows: IcsCandidate[]): Buffer {
  // Bind the exact file, selected activity type and eligibility snapshot to the preview.
  return Buffer.concat([Buffer.from(JSON.stringify([type, rows.map(row => [row.row, row.status])]) + "\0"), bytes]);
}
function publicRows(rows: IcsCandidate[]) {
  return rows.map(row => ({
    row: row.row, title: row.title, starts_at: row.starts_at, ends_at: row.ends_at,
    all_day: row.all_day, description: row.description, location: row.location,
    status: row.status, message: row.message,
  }));
}
export async function previewCalendarIcs(rows: IcsCandidate[], bytes: Buffer, type: string, actorId: string) {
  const inspected = await inspect(prisma, rows, type);
  return {
    rows: publicRows(inspected),
    preview_token: createImportPreviewTicket("calendar-ics", actorId, ticketBytes(bytes, type, inspected)),
  };
}

export async function commitCalendarIcs(
  rows: IcsCandidate[], bytes: Buffer, type: string, actorId: string, token: string, selected: number[],
) {
  if (process.env.CTIS_IMPORT_WRITES_ENABLED !== "true") {
    throw new IcsImportError(503, "IMPORT_WRITES_DISABLED", "Impor data belum diaktifkan pada server.");
  }
  return prisma.$transaction(async tx => {
    for (const permission of calendarImportPermissions) await assertUserPermission(tx, actorId, permission);
    const inspected = await inspect(tx, rows, type);
    assertImportPreviewTicket(token, "calendar-ics", actorId, ticketBytes(bytes, type, inspected));
    const wanted = new Set(selected);
    const candidates = inspected.filter(row => wanted.has(row.row) && row.status === "ready");
    if (!candidates.length || candidates.length !== wanted.size || selected.length !== wanted.size) {
      throw new IcsImportError(422, "INVALID_SELECTION", "Pilih hanya agenda yang berstatus siap diimpor.");
    }
    for (const row of candidates) {
      const input = parseActivityMutation({
        title: row.title, activity_type: type, starts_at: row.starts_at,
        ends_at: row.ends_at, description: row.description, location: row.location,
        status: "SCHEDULED", stakeholder_ids: [],
      });
      await createActivity(input, actorId, undefined, tx, row.code!);
    }
    await tx.auditLog.create({ data: {
      actorId, action: "administration.calendar.ics.imported", entityType: "import_batch",
      entityId: randomUUID(), details: { kind: "calendar-ics", rows: candidates.length },
    } });
    const first = candidates.map(row => row.starts_at!).sort()[0];
    return { created: candidates.length, first_starts_at: first };
  }, { isolationLevel: "Serializable", maxWait: 5000, timeout: 120000 });
}
