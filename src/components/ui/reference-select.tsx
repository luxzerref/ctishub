"use client";

import { useEffect, useState } from "react";

import type { ReferenceCategory } from "@/modules/admin/reference-options";

export type ReferenceChoice = { code: string; label: string };

export function useReferenceOptions(category: ReferenceCategory) {
  const [options, setOptions] = useState<ReferenceChoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(false);
    void fetch("/api/v1/reference-options?category=" + encodeURIComponent(category), {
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
  }, [category]);

  return { options, loading, error };
}

export function ReferenceSelect({
  category, name, currentValue = "", optional = true, placeholder = "Belum ditetapkan",
}: {
  category: ReferenceCategory; name: string; currentValue?: string | null;
  optional?: boolean; placeholder?: string;
}) {
  const { options, loading, error } = useReferenceOptions(category);
  const [selected, setSelected] = useState(currentValue ?? "");
  const hasLegacyValue = Boolean(selected && !options.some((item) => item.code === selected));

  return (
    <>
      <select
        aria-label={category.replaceAll("_", " ")}
        disabled={loading || error}
        name={name}
        onChange={(event) => setSelected(event.target.value)}
        required={!optional}
        value={selected}
      >
        <option value="">{loading ? "Memuat pilihan..." : placeholder}</option>
        {options.map((option) => (
          <option key={option.code} value={option.code}>{option.label}</option>
        ))}
        {hasLegacyValue && !loading && !error ? (
          <option value={selected}>{selected} (tersimpan / nonaktif)</option>
        ) : null}
      </select>
      {error ? <span className="form-error" role="alert">Pilihan tidak dapat dimuat. Coba buka ulang halaman.</span> : null}
    </>
  );
}
