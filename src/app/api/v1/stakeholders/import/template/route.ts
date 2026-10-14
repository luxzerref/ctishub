import { requireServerPermission } from "@/modules/auth/authorization";
import { createStakeholderImportTemplate } from "@/modules/stakeholders/import";
import { stakeholderApiError } from "@/modules/stakeholders/http";

export async function GET(request: Request) {
  const authorization = await requireServerPermission("stakeholders:import");
  if (!authorization.ok) {
    return stakeholderApiError(
      authorization.status,
      authorization.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
      authorization.status === 401 ? "Authentication required." : "Permission denied.",
    );
  }
  const format = new URL(request.url).searchParams.get("format") ?? "xlsx";
  if (format !== "csv" && format !== "xlsx") {
    return stakeholderApiError(400, "INVALID_FORMAT", "Template format must be CSV or XLSX.");
  }
  const body = await createStakeholderImportTemplate(format);
  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": format === "csv"
        ? "text/csv; charset=utf-8"
        : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="ctis-stakeholders-template.${format}"`,
      "Cache-Control": "no-store",
    },
  });
}
