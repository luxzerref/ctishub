import type { Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { assertUserPermission } from "@/modules/auth/authorization";
import { referenceCodeIsSelectable } from "@/modules/admin/reference-options";
import { createActivity, parseActivityMutation } from "@/modules/activities/mutations";
import { IcsImportError, type IcsCandidate } from "@/modules/activities/ics-import";
import { comparableIcsTitle, icsStorageCode, isIcsSelection, maxIcsSelections, resolveIcsActivityType, type IcsSelection } from "@/modules/activities/ics-import-shared";
import { addCalendarDays, jakartaDateToUtc, utcToJakartaDateTime } from "@/modules/activities/time";
import { createImportPreviewTicket, assertImportPreviewTicket } from "@/modules/admin/import/preview-ticket";
import type { ReferenceLookupChoice } from "@/modules/reference/resolve";

type Client = Pick<Prisma.TransactionClient, "ctisActivity">;
export const calendarImportPermissions = ["activities:read", "activities:create", "activities:import"] as const;
const dayKey = (value: string | Date) => utcToJakartaDateTime(value).date;

async function inspect(client: Client, rows: IcsCandidate[]): Promise<IcsCandidate[]> {
  const ready = rows.filter(row => row.status === "ready");
  if (!ready.length) return rows;
  const days = [...new Set(ready.filter(row => row.all_day).map(row => dayKey(row.starts_at!)))];
  const existing = await client.ctisActivity.findMany({
    where: { OR: [
      { importCode: { in: ready.flatMap(row => [row.code!, icsStorageCode(row.code!, true)]) } },
      ...days.map(day => ({ startsAt: { gte: jakartaDateToUtc(day)!, lt: jakartaDateToUtc(addCalendarDays(day, 1))! } })),
      ...ready.filter(row => !row.all_day).map(row => ({
        title: { equals: row.title, mode: "insensitive" as const },
        startsAt: new Date(row.starts_at!),
      })),
    ] },
    select: { importCode: true, title: true, startsAt: true },
    take: 10001,
  });
  if (existing.length > 10000) throw new IcsImportError(422, "TOO_MANY_MATCHES", "Terlalu banyak kegiatan untuk pemeriksaan duplikat. Gunakan file dengan rentang yang lebih kecil.");
  const codes = new Set(existing.map(item => item.importCode));
  const natural = new Set(existing.map(item => item.title.toLowerCase() + "\0" + item.startsAt.toISOString()));
  const byDay = new Set(existing.map(item => comparableIcsTitle(item.title) + "\0" + dayKey(item.startsAt)));
  return rows.map(row => {
    if (row.status !== "ready") return row;
    if (codes.has(row.code) || codes.has(icsStorageCode(row.code!, true)) ||
        natural.has(row.title.toLowerCase() + "\0" + row.starts_at)) {
      return { ...row, status: "duplicate" as const, message: "Agenda sudah ada, termasuk arsip; data lama tidak ditimpa." };
    }
    const title = comparableIcsTitle(row.title);
    if (row.all_day && title && byDay.has(title + "\0" + dayKey(row.starts_at!))) {
      return { ...row, status: "duplicate" as const, message: "Kemungkinan duplikat: judul serupa pada tanggal WIB yang sama. Periksa kegiatan yang sudah ada sebelum mengimpor terpisah." };
    }
    return row;
  });
}
function ticketBytes(bytes: Buffer, rows: IcsCandidate[]): Buffer {
  return Buffer.concat([Buffer.from(JSON.stringify(rows.map(row => [row.row, row.status])) + "\0"), bytes]);
}
function publicRows(rows: IcsCandidate[], choices: readonly ReferenceLookupChoice[]) {
  return rows.map(row => {
    const classification = row.status === "ready" ? resolveIcsActivityType(row, choices) : null;
    return {
      row: row.row, title: row.title, starts_at: row.starts_at, ends_at: row.ends_at,
      all_day: row.all_day, description: row.description, location: row.location,
      status: row.status, message: row.message,
      suggested_activity_type: classification?.code ?? null,
      classification_message: classification?.message ?? "",
    };
  });
}
export async function previewCalendarIcs(rows: IcsCandidate[], bytes: Buffer, actorId: string) {
  const [inspected, choices] = await Promise.all([
    inspect(prisma, rows),
    prisma.referenceOption.findMany({
      where: { category: "activity_type", isActive: true },
      select: { id: true, code: true, label: true, importAlias: true, importAliases: { select: { alias: true } } },
      take: 500,
    }),
  ]);
  return {
    rows: publicRows(inspected, choices),
    preview_token: createImportPreviewTicket("calendar-ics", actorId, ticketBytes(bytes, inspected)),
  };
}
export async function commitCalendarIcs(
  rows: IcsCandidate[], bytes: Buffer, actorId: string, token: string, selected: IcsSelection[],
) {
  if (process.env.CTIS_IMPORT_WRITES_ENABLED !== "true") {
    throw new IcsImportError(503, "IMPORT_WRITES_DISABLED", "Impor data belum diaktifkan pada server.");
  }
  if (!selected.length || selected.length > maxIcsSelections || !selected.every(isIcsSelection)) {
    throw new IcsImportError(422, "INVALID_SELECTION", "Pilih maksimal 200 agenda dan lengkapi jenis serta status kegiatan.");
  }
  return prisma.$transaction(async tx => {
    for (const permission of calendarImportPermissions) await assertUserPermission(tx, actorId, permission);
    const inspected = await inspect(tx, rows);
    assertImportPreviewTicket(token, "calendar-ics", actorId, ticketBytes(bytes, inspected));
    const wanted = new Map(selected.map(choice => [choice.row, choice]));
    const candidates = inspected.filter(row => wanted.has(row.row) && row.status === "ready");
    if (!candidates.length || candidates.length !== wanted.size || selected.length !== wanted.size) {
      throw new IcsImportError(422, "INVALID_SELECTION", "Pilih hanya agenda yang berstatus siap diimpor.");
    }
    for (const type of new Set(selected.map(choice => choice.activity_type))) {
      if (!await referenceCodeIsSelectable(tx, "activity_type", type)) {
        throw new IcsImportError(400, "INVALID_ACTIVITY_TYPE", "Salah satu jenis kegiatan tidak lagi aktif. Lakukan pratinjau ulang.");
      }
    }
    for (const row of candidates) {
      const choice = wanted.get(row.row)!;
      const input = parseActivityMutation({
        title: row.title, activity_type: choice.activity_type, starts_at: row.starts_at,
        ends_at: row.ends_at, description: row.description, location: row.location,
        status: choice.status, stakeholder_ids: [],
      });
      await createActivity(input, actorId, undefined, tx, icsStorageCode(row.code!, row.all_day));
    }
    await tx.auditLog.create({ data: {
      actorId, action: "administration.calendar.ics.imported", entityType: "import_batch",
      entityId: randomUUID(), details: { kind: "calendar-ics", rows: candidates.length },
    } });
    return { created: candidates.length, first_starts_at: candidates.map(row => row.starts_at!).sort()[0] };
  }, { isolationLevel: "Serializable", maxWait: 5000, timeout: 120000 });
}
