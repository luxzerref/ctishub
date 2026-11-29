"use client";

import { useEffect, useRef, useState } from "react";

import { ReferenceSelect, useReferenceOptions } from "@/components/ui/reference-select";
import { classificationPairError } from "@/modules/stakeholders/managed-classification";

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
        placeholder="Cari nama stakeholder..."
        onChange={(event) => { setSearch(event.target.value); setSelected(null); }} />
      <select aria-label="Pilih organisasi induk dari hasil pencarian" value={selected?.id ?? ""}
        onChange={(event) => {
          const choice = renderedChoices.find((row) => row.id === event.target.value) ?? null;
          setSelected(choice);
          if (choice) setSearch(choice.name);
        }}>
        <option value="">{loading ? "Mencari..." : "Belum diisi / pilih dari hasil"}</option>
        {renderedChoices.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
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
  initialLabel = "",
  initialParent,
  stakeholderId,
}: {
  sectorId: string;
  initialSectorId?: string;
  initialOwnership?: string | null;
  initialSubsector?: string | null;
  initialSupervisor?: string | null;
  initialLabel?: string | null;
  initialParent?: ParentChoice | null;
  stakeholderId?: string;
}) {
  const { options: subsectors, loading, error } = useReferenceOptions("industry_subsector", sectorId);
  const supervisors = useReferenceOptions("sector_supervisor", undefined, true);
  const labels = useReferenceOptions("ctis_label", undefined, true);
  const [subsector, setSubsector] = useState(initialSubsector ?? "");
  const [supervisor, setSupervisor] = useState(initialSupervisor ?? "");
  const [ctisLabel, setCtisLabel] = useState(initialLabel ?? "");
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
        <select name="pembina_sektor" value={supervisor}
          onChange={(event) => {
            const nextSupervisor = event.target.value;
            setSupervisor(nextSupervisor);
            setCtisLabel(current => classificationPairError({
              supervisors: supervisors.options, labels: labels.options,
            }, nextSupervisor, current, initialSupervisor, initialLabel) ? "" : current);
          }}>
          <option value="">Belum ditetapkan</option>
          {supervisors.options.filter(option => option.isActive !== false || option.code === supervisor).map(option => (
            <option key={option.code} value={option.code}>{option.label}{option.isActive === false ? " (nonaktif)" : ""}</option>
          ))}
          {supervisor && !supervisors.options.some(option => option.code === supervisor)
            ? <option value={supervisor}>{supervisor} (tersimpan)</option> : null}
        </select>
        {supervisors.error ? <small className="form-error" role="alert">Pembina Sektor gagal dimuat.</small> : null}
        <small>Klasifikasi pembinaan internal; berbeda dari Sektor IIV.</small>
      </label>
      <label className="field">
        Labeling CTIS (opsional)
        <select name="labeling_ctis" value={ctisLabel}
          onChange={(event) => setCtisLabel(event.target.value)}>
          <option value="">Belum ditetapkan</option>
          {labels.options.filter(option =>
            (option.isActive !== false || option.code === ctisLabel) &&
            (!supervisor || option.supervisorOption?.code === supervisor)
          ).map(option => (
            <option key={option.code} value={option.code}>{option.label}{option.isActive === false ? " (nonaktif)" : ""}</option>
          ))}
          {ctisLabel && !labels.options.some(option => option.code === ctisLabel)
            ? <option value={ctisLabel}>{ctisLabel} (tersimpan)</option> : null}
        </select>
        {labels.error ? <small className="form-error" role="alert">Labeling CTIS gagal dimuat.</small> : null}
        <small>{supervisor
          ? "Pilihan mengikuti Pembina Sektor yang dipilih."
          : "Pembina belum ditetapkan: semua Labeling CTIS dapat dipilih."}</small>
      </label>
      <ParentStakeholderLookup initialParent={initialParent} stakeholderId={stakeholderId} />
    </>
  );
}
