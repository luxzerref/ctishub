"use client";

import { useEffect, useRef, useState } from "react";

import { ReferenceSelect, useReferenceOptions } from "@/components/ui/reference-select";
import { sectorSupervisorOptions } from "@/modules/stakeholders/sector-supervisors";

type ParentChoice = { id: string; name: string; code: string };

function ParentStakeholderLookup({
  initialParent,
  stakeholderId,
}: {
  initialParent?: ParentChoice | null;
  stakeholderId?: string;
}) {
  const [selected, setSelected] = useState<ParentChoice | null>(initialParent ?? null);
  const [search, setSearch] = useState(initialParent?.name ?? "");
  const [choices, setChoices] = useState<ParentChoice[]>([]);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (search.trim().length < 2) { setChoices([]); setLoading(false); return; }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const qs = new URLSearchParams({ search: search.trim() });
      if (stakeholderId) qs.set("exclude_id", stakeholderId);
      setError(false); setLoading(true);
      void fetch("/api/v1/stakeholders/lookup?" + qs, { cache: "no-store", signal: controller.signal })
        .then(async (response) => {
          if (!response.ok) throw new Error("LOOKUP_FAILED");
          const body = await response.json() as { data: ParentChoice[] };
          if (!controller.signal.aborted) setChoices(body.data);
        })
        .catch(() => { if (!controller.signal.aborted) setError(true); })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [search, stakeholderId]);

  const renderedChoices = selected && !choices.some((row) => row.id === selected.id)
    ? [selected, ...choices] : choices;
  return (
    <div className="field">
      <label htmlFor="stakeholder-parent-search">Organisasi induk (opsional)</label>
      <input id="stakeholder-parent-search" type="search" value={search}
        placeholder="Cari nama atau kode stakeholder..."
        onChange={(event) => { setSearch(event.target.value); setSelected(null); }} />
      <select aria-label="Pilih organisasi induk dari hasil pencarian" value={selected?.id ?? ""}
        onChange={(event) => {
          const choice = renderedChoices.find((row) => row.id === event.target.value) ?? null;
          setSelected(choice);
          if (choice) setSearch(choice.name);
        }}>
        <option value="">{loading ? "Mencari..." : "Belum diisi / pilih dari hasil"}</option>
        {renderedChoices.map((row) => <option key={row.id} value={row.id}>{row.name} ({row.code})</option>)}
      </select>
      <input type="hidden" name="parent_stakeholder_id" value={selected?.id ?? ""} />
      {error ? <small className="form-error" role="alert">Pencarian induk gagal. Coba ulang.</small> : null}
      <small>Hanya stakeholder yang sudah terdaftar dapat dipilih. Kosongkan pencarian untuk melepas relasi.</small>
    </div>
  );
}

export function StakeholderProfileFields({
  sectorId,
  initialSectorId = "",
  initialOwnership = "",
  initialSubsector = "",
  initialSupervisor = "",
  initialParent,
  stakeholderId,
}: {
  sectorId: string;
  initialSectorId?: string;
  initialOwnership?: string | null;
  initialSubsector?: string | null;
  initialSupervisor?: string | null;
  initialParent?: ParentChoice | null;
  stakeholderId?: string;
}) {
  const { options: subsectors, loading, error } = useReferenceOptions("industry_subsector", sectorId);
  const [subsector, setSubsector] = useState(initialSubsector ?? "");
  const previousSectorId = useRef(initialSectorId);
  useEffect(() => {
    if (previousSectorId.current !== sectorId) {
      setSubsector("");
      previousSectorId.current = sectorId;
    }
  }, [sectorId]);
  const selectedIsRetired = Boolean(subsector && !loading && !subsectors.some((row) => row.code === subsector));

  return (
    <>
      <label className="field">
        Ownership Type (opsional)
        <ReferenceSelect category="ownership_type" currentValue={initialOwnership}
          name="ownership_type" placeholder="Belum diisi" />
      </label>
      <label className="field">
        Industry Subsector (opsional)
        <select name="industry_subsector" disabled={!sectorId || loading || error}
          value={subsector} onChange={(event) => setSubsector(event.target.value)}>
          <option value="">{loading && sectorId ? "Memuat subsektor..." : "Belum diisi"}</option>
          {subsectors.map((row) => <option key={row.code} value={row.code}>{row.label}</option>)}
          {selectedIsRetired ? <option value={subsector}>{subsector} (tersimpan / nonaktif)</option> : null}
        </select>
        {error ? <small className="form-error" role="alert">Daftar subsektor tidak dapat dimuat.</small> : null}
      </label>
      <label className="field">
        Pembina Sektor (opsional)
        <select name="pembina_sektor" defaultValue={initialSupervisor ?? ""}>
          <option value="">Belum ditetapkan</option>
          {sectorSupervisorOptions.map(option => (
            <option key={option.code} value={option.code}>
              {option.code === "INT" ? option.name : `${option.code} — ${option.name}`}
            </option>
          ))}
        </select>
        <small>Klasifikasi pembinaan internal; berbeda dari Sektor (SKT).</small>
      </label>
      <ParentStakeholderLookup initialParent={initialParent} stakeholderId={stakeholderId} />
    </>
  );
}
