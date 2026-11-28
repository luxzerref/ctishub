"use client";

import type { ReactNode } from "react";
import { Icon } from "@/components/ui/icon";

export type CtisTableViewMode = "table" | "card";

type CtisTableViewProps = {
  className: string;
  view: CtisTableViewMode;
  onViewChange: (view: CtisTableViewMode) => void;
  children: ReactNode;
  cardControls?: ReactNode;
};

/** Both views use the same table, rows and action handlers. The parent owns
 * the selected view so loading, filters and pagination cannot reset it. */
export function CtisTableView({ className, view, onViewChange, children, cardControls }: CtisTableViewProps) {
  return (
    <>
      <div className="ctis-table-view-toolbar">
        <div className="ctis-table-view-toggle" role="group" aria-label="Mode tampilan">
          <button type="button" aria-pressed={view === "table"} onClick={() => onViewChange("table")}>
            <Icon name="menu" /> Tabel
          </button>
          <button type="button" aria-pressed={view === "card"} onClick={() => onViewChange("card")}>
            <Icon name="grid" /> Kartu
          </button>
        </div>
        {view === "card" ? cardControls : (
          <span className="ctis-table-view-hint">Geser tabel ke samping untuk melihat kolom lainnya.</span>
        )}
      </div>
      <div
        className={className}
        data-table-view={view}
        role={view === "table" ? "region" : undefined}
        aria-label={view === "table" ? "Tabel data, dapat digeser ke samping" : undefined}
        tabIndex={view === "table" ? 0 : undefined}
      >
        {children}
      </div>
    </>
  );
}
