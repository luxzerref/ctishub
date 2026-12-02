import type { ReactNode } from "react";

/** Wrapping and spacing only; caller retains permission checks. */
export function CtisRowActions({ label, children }: { label: string; children: ReactNode }) {
  return <div className="ctis-row-actions" role="group" aria-label={label}>{children}</div>;
}
