const actionLabels = {
  "vm_credential.created": "Credential dibuat",
  "vm_credential.rotated": "Credential diperbarui",
  "vm_credential.reveal_attempted": "Percobaan reveal",
  "vm_credential.revealed": "Reveal berhasil",
  "vm_credential.reveal_denied": "Reveal ditolak",
  "vm_credential.reveal_failed": "Reveal gagal",
} as const;
export const vmCredentialAuditActions = Object.keys(actionLabels) as Array<keyof typeof actionLabels>;
export function vmCredentialAuditLabel(action: string): string {
  return actionLabels[action as keyof typeof actionLabels] ?? "Aktivitas credential";
}
