import { prisma } from "@/lib/prisma";
import { requireServerPermission } from "@/modules/auth/authorization";
import { permissionError, infrastructureApiError } from "@/modules/infrastructure/http";
import { isVmCredentialTransportEnabled } from "@/modules/infrastructure/vm-credentials/access";
import { LocalFileKeyProvider } from "@/modules/infrastructure/vm-credentials/local-key-provider";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireServerPermission("vm-assets:read");
  if (!auth.ok) return permissionError(auth.status);
  if (!auth.actor.permissions.has("vm-credentials:set") && !auth.actor.permissions.has("vm-credentials:reveal")) return permissionError(403);
  const { id } = await context.params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return infrastructureApiError(400, "VALIDATION_ERROR", "Invalid VM identifier.");
  const asset = await prisma.vmAsset.findFirst({ where: { id, archivedAt: null }, select: { id: true } }).catch(() => null);
  if (!asset) return infrastructureApiError(404, "NOT_FOUND", "VM asset not found.");
  let reason: string | null = null;
  if (process.env.CTIS_VM_CREDENTIALS_ENABLED !== "true") reason = "VAULT_DISABLED";
  else if (!isVmCredentialTransportEnabled(request)) reason = "SECURE_TRANSPORT_REQUIRED";
  else {
    try {
      const current = await LocalFileKeyProvider.fromEnvironment().getCurrentKey();
      current.key.fill(0);
    } catch {
      reason = "CREDENTIAL_STORAGE_UNAVAILABLE";
    }
  }
  return Response.json({ data: { ready: reason === null, reason } }, { headers: { "Cache-Control": "private, no-store" } });
}
