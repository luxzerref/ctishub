/** Keep unknown actor attribution explicit. CLI source does not imply a web account. */
export function auditActorDisplay(entry: {
  actor: { fullName: string; email: string } | null;
  source?: string | null;
  action: string;
}): { name: string; detail: string } {
  if (entry.actor) return { name: entry.actor.fullName, detail: entry.actor.email };
  if (entry.source === "qa_operator_cli") return {
    name: "Operator terminal (QA)",
    detail: entry.action === "administration.permissions.qa_catalog_registered"
      ? "Registrasi katalog izin melalui CLI"
      : "Aktivitas melalui CLI QA",
  };
  return { name: "Aktor tidak tercatat", detail: "Tidak ada akun pengguna terkait" };
}
