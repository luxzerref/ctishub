import { prisma } from "@/lib/prisma";
import { requireServerPermission } from "@/modules/auth/authorization";
import { infrastructureApiError, permissionError } from "@/modules/infrastructure/http";
import { vmCredentialAuditActions, vmCredentialAuditLabel } from "@/modules/infrastructure/vm-credentials/history";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  // Existing audit permission is required in addition to both asset and vault read.
  for (const permission of ["vm-assets:read", "vm-credentials:read", "administration:audit-read"]) {
    const authorization = await requireServerPermission(permission);
    if (!authorization.ok) return permissionError(authorization.status);
  }
  const { id } = await context.params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return infrastructureApiError(400, "VALIDATION_ERROR", "Invalid VM identifier.");
  try {
    const asset = await prisma.vmAsset.findFirst({ where: { id, archivedAt: null }, select: { id: true } });
    if (!asset) return infrastructureApiError(404, "NOT_FOUND", "VM asset not found.");
    const credentials = await prisma.vmCredential.findMany({
      where: { vmAssetId: id }, select: { id: true, label: true },
    });
    const labels = new Map(credentials.map(row => [row.id, row.label]));
    const rows = credentials.length ? await prisma.auditLog.findMany({
      where: {
        entityType: "vm_credential",
        entityId: { in: credentials.map(row => row.id) },
        action: { in: [...vmCredentialAuditActions] },
        OR: [
          { details: { path: ["vm_asset_id"], equals: id } },
          // Legacy decrypt failures were recorded only after ownership lookup,
          // and omitted vm_asset_id. Their credential ID is a reliable link.
          { action: "vm_credential.reveal_failed" },
        ],
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 100,
      select: { id: true, action: true, entityId: true, createdAt: true, actor: { select: { fullName: true } } },
    }) : [];
    return Response.json({ data: rows.map(row => ({
      id: row.id, action: row.action, activity: vmCredentialAuditLabel(row.action),
      credential_label: labels.get(row.entityId) ?? "Credential",
      actor_name: row.actor?.fullName ?? "Aktor tidak tercatat",
      created_at: row.createdAt.toISOString(),
    })) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("VM credential history failed.", { errorName: error instanceof Error ? error.name : "UnknownError" });
    return infrastructureApiError(500, "INTERNAL_ERROR", "Credential history unavailable.");
  }
}
