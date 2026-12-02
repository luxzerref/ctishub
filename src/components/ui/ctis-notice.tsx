import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/icon";

export type CtisNoticeTone = "success" | "warning" | "error" | "info";
const notices: Record<CtisNoticeTone, { icon: IconName; label: string }> = {
  success: { icon: "check-circle", label: "Berhasil" },
  warning: { icon: "clock", label: "Perhatian" },
  error: { icon: "ban", label: "Gagal" },
  info: { icon: "file", label: "Informasi" },
};

export function CtisNotice({ tone = "info", title, children }: {
  tone?: CtisNoticeTone; title?: string; children: ReactNode;
}) {
  return <div className={`ctis-notice ctis-notice--${tone}`} role={tone === "error" ? "alert" : "status"}>
    <Icon name={notices[tone].icon} />
    <div><strong>{title ?? notices[tone].label}</strong><div className="ctis-notice-message">{children}</div></div>
  </div>;
}
