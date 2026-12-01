"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import {
  activityMethodLabels,
  activityStatusLabels,
  activityMethods,
  activityStatuses,
} from "@/modules/activities/contract";
import type { ActivityDto, ActivityStakeholderDto } from "@/modules/activities/read";
import { useReferenceOptions } from "@/components/ui/reference-select";
import { jakartaDateTimeToUtc, utcToJakartaDateTime } from "@/modules/activities/time";
import { CtisButton, CtisFormSection } from "@/components/ui/ctis-actions";

type StakeholderOption = ActivityStakeholderDto;

export function ActivityForm({
  activity,
  canReadStakeholders,
  onCancel,
  onSaved,
}: {
  activity?: ActivityDto;
  canReadStakeholders: boolean;
  onCancel?: () => void;
  onSaved?: (id: string) => void;
}) {
  const router = useRouter();
  const initialStart = activity ? utcToJakartaDateTime(activity.starts_at) : { date: "", time: "" };
  const initialEnd = activity?.ends_at ? utcToJakartaDateTime(activity.ends_at) : { date: "", time: "" };
  const [title, setTitle] = useState(activity?.title ?? "");
  const [activityType, setActivityType] = useState(activity?.activity_type ?? "BIMTEK");
  const {
    options: activityTypeChoices, loading: activityTypesLoading, error: activityTypesError,
  } = useReferenceOptions("activity_type");

  useEffect(() => {
    if (!activity && !activityTypesLoading && activityTypeChoices.length &&
        !activityTypeChoices.some((choice) => choice.code === activityType)) {
      setActivityType(activityTypeChoices[0].code);
    }
  }, [activity, activityType, activityTypeChoices, activityTypesLoading]);

  const [description, setDescription] = useState(activity?.description ?? "");
  const [startsDate, setStartsDate] = useState(initialStart.date);
  const [startsTime, setStartsTime] = useState(initialStart.time);
  const [endsDate, setEndsDate] = useState(initialEnd.date);
  const [endsTime, setEndsTime] = useState(initialEnd.time);
  const [picName, setPicName] = useState(activity?.pic_name ?? "");
  const [method, setMethod] = useState(activity?.method ?? "");
  const [location, setLocation] = useState(activity?.location ?? "");
  const [meetingUrl, setMeetingUrl] = useState(activity?.meeting_url ?? "");
  const [status, setStatus] = useState(activity?.status ?? "SCHEDULED");
  const [resultNotes, setResultNotes] = useState(activity?.result_notes ?? "");
  const [stakeholders] = useState<StakeholderOption[]>(activity?.stakeholders ?? []);
  const [selectedStakeholderIds, setSelectedStakeholderIds] = useState<string[]>(
    activity?.stakeholders.map(({ id }) => id) ?? [],
  );
  const [stakeholderSearch, setStakeholderSearch] = useState("");
  const [stakeholderOptions, setStakeholderOptions] = useState<StakeholderOption[]>(activity?.stakeholders ?? []);
  const [loadingStakeholders, setLoadingStakeholders] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!canReadStakeholders) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoadingStakeholders(true);
      try {
        const query = new URLSearchParams();
        if (stakeholderSearch.trim()) query.set("search", stakeholderSearch.trim());
        const response = await fetch(`/api/v1/activities/stakeholders?${query}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Stakeholder lookup failed.");
        const result = (await response.json()) as { data: StakeholderOption[] };
        if (!controller.signal.aborted) {
          const merged = [...stakeholders, ...result.data];
          setStakeholderOptions([...new Map(merged.map((item) => [item.id, item])).values()]);
        }
      } catch {
        if (!controller.signal.aborted) setError("Daftar stakeholder tidak dapat dimuat.");
      } finally {
        if (!controller.signal.aborted) setLoadingStakeholders(false);
      }
    }, 180);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [canReadStakeholders, stakeholderSearch, stakeholders]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setError("");
    const startsAt = jakartaDateTimeToUtc(startsDate, startsTime);
    const hasEnd = Boolean(endsDate || endsTime);
    const endsAt = hasEnd ? jakartaDateTimeToUtc(endsDate, endsTime) : null;
    if (!startsAt || (hasEnd && !endsAt)) {
      setError("Tanggal atau waktu tidak valid dalam zona waktu WIB.");
      return;
    }
    if (endsAt && endsAt <= startsAt) {
      setError("Waktu selesai harus lebih besar dari waktu mulai.");
      return;
    }
    setSaving(true);
    const payload: Record<string, unknown> = {
      title,
      activity_type: activityType,
      description: description || null,
      starts_at: startsAt.toISOString(),
      ends_at: endsAt?.toISOString() ?? null,
      pic_name: picName.trim() || null,
      method: method || null,
      location: location || null,
      meeting_url: meetingUrl || null,
      status,
      result_notes: resultNotes || null,
    };
    if (canReadStakeholders) payload.stakeholder_ids = selectedStakeholderIds;

    try {
      const response = await fetch(
        activity ? `/api/v1/activities/${encodeURIComponent(activity.id)}` : "/api/v1/activities",
        {
          method: activity ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const result = (await response.json().catch(() => null)) as
        | { data?: { id?: string }; error?: { code?: string } }
        | null;
      if (!response.ok) {
        setError(
          response.status === 403
            ? "Akun Anda belum memiliki permission untuk menyimpan kegiatan."
            : result?.error?.code === "INVALID_DATE_ORDER"
              ? "Waktu selesai harus lebih besar dari waktu mulai."
              : "Kegiatan belum berhasil disimpan. Periksa isian dan coba lagi.",
        );
        return;
      }
      const id = activity?.id ?? result?.data?.id;
      if (!id) {
        setError("Kegiatan tersimpan, tetapi respons server tidak memuat identitas kegiatan.");
        return;
      }
      onSaved?.(id);
      router.push(`/activities/${encodeURIComponent(id)}?saved=true`);
      router.refresh();
    } catch {
      setError("Layanan tidak dapat dijangkau. Coba kembali.");
    } finally {
      setSaving(false);
    }
  }

  function toggleStakeholder(id: string) {
    setSelectedStakeholderIds((current) =>
      current.includes(id) ? current.filter((selectedId) => selectedId !== id) : [...current, id],
    );
  }

  return (
    <section aria-labelledby="activity-form-title" className="panel activity-form-panel ctis-form-panel">
      <div className="panel-head">
        <div>
          <h2 id="activity-form-title">{activity ? "Edit kegiatan" : "Tambah kegiatan"}</h2>
          <p>Waktu disimpan sebagai UTC dan ditampilkan dalam WIB (Asia/Jakarta).</p>
        </div>
      </div>
      <form className="form-grid activity-form ctis-form-layout" onSubmit={submit}>
        <CtisFormSection title="Informasi Kegiatan" description="Identitas kegiatan, jadwal, dan penanggung jawab." icon="activity" />
        <label className="field activity-form-wide">
          Nama Kegiatan
          <input autoComplete="off" maxLength={200} onChange={(event) => setTitle(event.target.value)} required value={title} />
        </label>
        <label className="field">
          Jenis Kegiatan
          <select disabled={activityTypesLoading || activityTypesError}
            onChange={(event) => setActivityType(event.target.value)} required value={activityType}>
            {activityTypeChoices.map((choice) => (
              <option key={choice.code} value={choice.code}>{choice.label}</option>
            ))}
            {activityType && !activityTypeChoices.some((choice) => choice.code === activityType) ? (
              <option value={activityType}>{activityType} (pilihan lama / nonaktif)</option>
            ) : null}
          </select>
          {activityTypesError ? <span className="form-error" role="alert">Jenis kegiatan gagal dimuat.</span> : null}
        </label>
        <label className="field">
          Status
          <select onChange={(event) => setStatus(event.target.value)} required value={status}>
            {activityStatuses.map((item) => <option key={item} value={item}>{activityStatusLabels[item]}</option>)}
          </select>
        </label>
        <label className="field">
          Tanggal Mulai (WIB)
          <input onChange={(event) => setStartsDate(event.target.value)} required type="date" value={startsDate} />
        </label>
        <label className="field">
          Waktu Mulai (WIB)
          <input onChange={(event) => setStartsTime(event.target.value)} required type="time" value={startsTime} />
        </label>
        <label className="field">
          Tanggal Selesai (WIB, opsional)
          <input onChange={(event) => setEndsDate(event.target.value)} type="date" value={endsDate} />
        </label>
        <label className="field">
          Waktu Selesai (WIB, opsional)
          <input onChange={(event) => setEndsTime(event.target.value)} type="time" value={endsTime} />
        </label>
        <label className="field">
          PIC Internal (opsional)
          <input autoComplete="name" maxLength={160} onChange={(event) => setPicName(event.target.value)} value={picName} />
        </label>
        <label className="field">
          Metode (opsional)
          <select onChange={(event) => setMethod(event.target.value)} value={method}>
            <option value="">Belum ditentukan</option>
            {activityMethods.map((item) => <option key={item} value={item}>{activityMethodLabels[item]}</option>)}
          </select>
        </label>
        <label className="field">
          Lokasi
          <input maxLength={300} onChange={(event) => setLocation(event.target.value)} value={location} />
        </label>
        <label className="field">
          Link Meeting
          <input maxLength={2048} onChange={(event) => setMeetingUrl(event.target.value)} placeholder="https://" type="url" value={meetingUrl} />
        </label>
        {canReadStakeholders ? (
          <fieldset className="field activity-stakeholder-picker activity-form-wide">
            <legend>Stakeholder Terkait (opsional)</legend>
            <label className="search-field">
              <span className="visually-hidden">Cari stakeholder</span>
              <input
                onChange={(event) => setStakeholderSearch(event.target.value)}
                placeholder="Cari nama stakeholder"
                type="search"
                value={stakeholderSearch}
              />
            </label>
            <div aria-busy={loadingStakeholders} className="activity-stakeholder-options">
              {stakeholderOptions
                .filter(({ id }) => selectedStakeholderIds.includes(id) || !stakeholderSearch.trim() ||
                  `${stakeholderOptions.find((option) => option.id === id)?.name ?? ""}`.toLowerCase().includes(stakeholderSearch.trim().toLowerCase()))
                .map((stakeholder) => (
                  <label className="activity-stakeholder-option" key={stakeholder.id}>
                    <input
                      checked={selectedStakeholderIds.includes(stakeholder.id)}
                      onChange={() => toggleStakeholder(stakeholder.id)}
                      type="checkbox"
                    />
                    <span>{stakeholder.name}</span>
                    <small>{stakeholder.code}</small>
                  </label>
                ))}
              {stakeholderOptions.length === 0 ? <span className="text-muted">Tidak ada stakeholder yang cocok.</span> : null}
            </div>
            {selectedStakeholderIds.length > 0 ? (
              <span className="text-muted">{selectedStakeholderIds.length} stakeholder dipilih</span>
            ) : null}
          </fieldset>
        ) : activity?.stakeholders.length ? (
          <p className="activity-permission-note activity-form-wide">
            Relasi stakeholder tidak dapat diubah tanpa permission `stakeholders:read`.
          </p>
        ) : null}
        <label className="field activity-form-wide">
          Deskripsi / Agenda
          <textarea maxLength={8000} onChange={(event) => setDescription(event.target.value)} rows={4} value={description} />
        </label>
        <label className="field activity-form-wide">
          Catatan / Hasil
          <textarea maxLength={8000} onChange={(event) => setResultNotes(event.target.value)} rows={4} value={resultNotes} />
        </label>
        {error ? <p className="form-error activity-form-wide" role="alert">{error}</p> : null}
        <div className="form-actions activity-form-wide">
          <CtisButton intent="neutral" disabled={saving}
            onClick={() => onCancel ? onCancel() : router.push("/activities")}>
            Batal
          </CtisButton>
          <CtisButton intent="save" icon="check-circle" busy={saving} type="submit">
            {saving ? "Menyimpan…" : activity ? "Simpan perubahan" : "Simpan kegiatan"}
          </CtisButton>
        </div>
      </form>
    </section>
  );
}
