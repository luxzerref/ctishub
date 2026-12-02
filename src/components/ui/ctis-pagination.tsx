"use client";

import type { ReactNode } from "react";
import { CtisButton, CtisIconButton } from "@/components/ui/ctis-actions";

export function paginationPageNumbers(page: number, totalPages: number): number[] {
  const last = Math.max(1, totalPages);
  const current = Math.min(last, Math.max(1, page));
  return Array.from(new Set([1, Math.max(1, current - 1), current, Math.min(last, current + 1), last]))
    .sort((a, b) => a - b);
}

/** Module owns page, API requests and filters. */
export function CtisPagination({ page, totalPages, onPageChange, label, summary }: {
  page: number; totalPages: number; onPageChange: (page: number) => void;
  label: string; summary?: ReactNode;
}) {
  const last = Math.max(1, totalPages);
  const pages = paginationPageNumbers(page, last);
  return <nav aria-label={label} className="stakeholder-pagination ctis-pagination">
    <span>{summary ?? `Halaman ${page} dari ${last}`}</span>
    <div className="ctis-pagination-controls">
      <CtisIconButton label="Halaman sebelumnya" intent="neutral" icon="arrow-left"
        disabled={page <= 1} onClick={() => onPageChange(Math.max(1, Math.min(last, page - 1)))} />
      {pages.map((number, index) => <span key={number} className="ctis-pagination-item">
        {index > 0 && number - pages[index - 1] > 1 ? <span aria-hidden="true">…</span> : null}
        <CtisButton intent="neutral" className="ctis-pagination-page"
          aria-current={number === page ? "page" : undefined} aria-label={`Halaman ${number}`}
          onClick={() => onPageChange(number)}>{number}</CtisButton>
      </span>)}
      <CtisIconButton label="Halaman berikutnya" intent="neutral" icon="arrow-right"
        disabled={page >= last} onClick={() => onPageChange(Math.min(last, page + 1))} />
    </div>
  </nav>;
}
