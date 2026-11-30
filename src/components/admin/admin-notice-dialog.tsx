"use client";

import { useEffect, useId, useRef } from "react";
import { CtisButton } from "@/components/ui/ctis-actions";
import { Icon } from "@/components/ui/icon";

/** Native modal keeps keyboard focus within the popup and restores it on close. */
export function AdminNoticeDialog({ error, feedback, onDismiss }: {
  error: string; feedback: string; onDismiss: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const messageId = useId();
  const message = error || feedback;
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (message && !dialog.open) dialog.showModal();
    if (!message && dialog.open) dialog.close();
  }, [message]);
  return (
    <dialog ref={ref} className="admin-notice-dialog" aria-labelledby={titleId}
      aria-describedby={messageId} onClose={onDismiss}>
      <div className="admin-notice-body">
        <span className={error ? "admin-notice-icon admin-notice-error" : "admin-notice-icon admin-notice-success"} aria-hidden="true">
          <Icon name={error ? "shield" : "check-circle"} />
        </span>
        <h2 id={titleId}>{error ? "Tindakan tidak dapat diproses" : "Berhasil"}</h2>
        <p id={messageId}>{message}</p>
        <CtisButton intent={error ? "neutral" : "save"} icon="check-circle"
          onClick={() => ref.current?.close()}>Mengerti</CtisButton>
      </div>
    </dialog>
  );
}
