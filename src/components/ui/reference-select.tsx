"use client";

import { useEffect, useState } from "react";

import type { ReferenceCategory } from "@/modules/reference/catalog";

export type ReferenceChoice = { code: string; label: string; badgeTone?: string | null; id?: string; isActive?: boolean; supervisorOption?: { code: string } | null };

export function useReferenceOptions(category: ReferenceCategory, sectorId?: string, includeInactive = false) {
  const [options, setOptions] = useState<ReferenceChoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(false);
    const qs = new URLSearchParams({ category });
    if (includeInactive) qs.set("include_inactive", "true");
    if (category === "industry_subsector" && sectorId) qs.set("sector_id", sectorId);
    if (category === "industry_subsector" && !sectorId) {
      setOptions([]); setLoading(false); return;
    }
    void fetch("/api/v1/reference-options?" + qs.toString(), {
      signal: controller.signal, cache: "no-store",
    }).then(async (response) => {
      if (!response.ok) throw new Error("Reference list failed");
      const result = await response.json() as { data: ReferenceChoice[] };
      if (!Array.isArray(result.data)) throw new Error("Invalid reference response");
      if (!controller.signal.aborted) setOptions(result.data);
    }).catch(() => {
      if (!controller.signal.aborted) setError(true);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [category, sectorId, includeInactive]);

  return { options, loading, error };
}

export function ReferenceSelect({
  category, name, currentValue = "", optional = true, placeholder = "Belum ditetapkan", sectorId,
}: {
  category: ReferenceCategory; name: string; currentValue?: string | null;
  optional?: boolean; placeholder?: string; sectorId?: string;
}) {
  const { options, loading, error } = useReferenceOptions(category, sectorId);
  const [selected, setSelected] = useState(currentValue ?? "");
  const hasLegacyValue = Boolean(selected && !options.some((item) => item.code === selected));

  return (
    <>
      <select
        aria-label={category.replaceAll("_", " ")}
        name={name}
        onChange={(event) => setSelected(event.target.value)}
        required={!optional}
        value={selected}
      >
        <option value="">{loading ? "Memuat pilihan..." : placeholder}</option>
        {options.map((option) => (
          <option key={option.code} value={option.code}>{option.label}</option>
        ))}
        {hasLegacyValue ? (
          <option value={selected}>
            {selected}{loading || error ? " (tersimpan)" : " (tersimpan / nonaktif)"}
          </option>
        ) : null}
      </select>
      {error ? <span className="form-error" role="alert">Pilihan tidak dapat dimuat. Coba buka ulang halaman.</span> : null}
    </>
  );
}
