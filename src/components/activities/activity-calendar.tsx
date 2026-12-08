"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import { useReferenceOptions } from "@/components/ui/reference-select";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingState } from "@/components/ui/loading-state";
import { CtisButton } from "@/components/ui/ctis-actions";
import { CalendarIcsImport } from "@/components/activities/calendar-ics-import";
import {
  activityStatusLabels,
  activityStatuses,
  type ActivityStatus,
} from "@/modules/activities/contract";
import type { ActivityDto, ActivityStakeholderDto } from "@/modules/activities/read";
import { activityCoversJakartaDate, addCalendarDays, formatJakartaDateTime, getJakartaToday, jakartaDateToUtc, utcToJakartaDateTime } from "@/modules/activities/time";

type CalendarView = "month" | "week";

function mondayOfWeek(date: string): string {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  return addCalendarDays(date, -((weekday + 6) % 7));
}

function monthRange(date: string): string[] {
  const [year, month] = date.split("-").map(Number);
  const first = `${year}-${String(month).padStart(2, "0")}-01`;
  const start = mondayOfWeek(first);
  return Array.from({ length: 42 }, (_, index) => addCalendarDays(start, index));
}

function eventCoversDate(activity: ActivityDto, date: string): boolean {
  return activityCoversJakartaDate(activity.starts_at, activity.ends_at, date);
}

export function ActivityCalendar({ canReadStakeholders = false, canImport = false }: { canReadStakeholders?: boolean; canImport?: boolean }) {
  const [view, setView] = useState<CalendarView>("month");
  const [selectedDate, setSelectedDate] = useState(getJakartaToday);
  const [activities, setActivities] = useState<ActivityDto[]>([]);
  const [activityType, setActivityType] = useState("");
  const { options: activityTypeChoices } = useReferenceOptions("activity_type");
  const [status, setStatus] = useState("");
  const [stakeholderId, setStakeholderId] = useState("");
  const [stakeholderSearch, setStakeholderSearch] = useState("");
  const [stakeholders, setStakeholders] = useState<ActivityStakeholderDto[]>([]);
  const [pic, setPic] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);

  const visibleDates = useMemo(() => {
    if (view === "month") return monthRange(selectedDate);
    const start = mondayOfWeek(selectedDate);
    return Array.from({ length: 7 }, (_, index) => addCalendarDays(start, index));
  }, [selectedDate, view]);

  const load = useCallback(async (signal: AbortSignal) => {
    const from = jakartaDateToUtc(visibleDates[0]);
    const to = jakartaDateToUtc(addCalendarDays(visibleDates[visibleDates.length - 1], 1));
    if (!from || !to) {
      setError(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(false);
    try {
      const query = new URLSearchParams({ from: from.toISOString(), to: to.toISOString() });
      if (activityType) query.set("activity_type", activityType);
      if (status) query.set("status", status);
      if (stakeholderId) query.set("stakeholder_id", stakeholderId);
      if (pic.trim()) query.set("pic", pic.trim());
      const response = await fetch(`/api/v1/activities/calendar?${query}`, { cache: "no-store", signal });
      if (!response.ok) throw new Error("Calendar request failed.");
      const result = (await response.json()) as { data: ActivityDto[] };
      if (!signal.aborted) setActivities(result.data);
    } catch {
      if (!signal.aborted) setError(true);
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, [activityType, pic, stakeholderId, status, visibleDates]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load, retry]);

  useEffect(() => {
    if (!canReadStakeholders) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const query = new URLSearchParams();
      if (stakeholderSearch.trim()) query.set("search", stakeholderSearch.trim());
      void fetch(`/api/v1/activities/stakeholders?${query}`, { cache: "no-store", signal: controller.signal })
        .then(async (response) => {
          if (!response.ok) throw new Error("Stakeholder options request failed.");
          const result = (await response.json()) as { data: ActivityStakeholderDto[] };
          if (!controller.signal.aborted) {
            setStakeholders([...new Map(result.data.map((item) => [item.id, item])).values()]);
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) setError(true);
        });
    }, 180);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [canReadStakeholders, stakeholderSearch]);

  function navigate(direction: -1 | 1) {
    if (view === "week") {
      setSelectedDate((date) => addCalendarDays(date, direction * 7));
      return;
    }
    const [year, month] = selectedDate.split("-").map(Number);
    const next = new Date(Date.UTC(year, month - 1 + direction, 1));
    setSelectedDate(`${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}-01`);
  }

  const heading = view === "month"
    ? new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "Asia/Jakarta" })
        .format(new Date(`${selectedDate}T12:00:00Z`))
    : `${new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", timeZone: "Asia/Jakarta" }).format(new Date(`${visibleDates[0]}T12:00:00Z`))} – ${new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" }).format(new Date(`${visibleDates[6]}T12:00:00Z`))}`;
  const currentMonth = selectedDate.slice(0, 7);
  const weekDays = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

  return (
    <>
      {canImport ? <CalendarIcsImport onImported={(date) => {
        setSelectedDate(date);
        setRetry(value => value + 1);
      }} /> : null}
      <section aria-label="Filter kalender kegiatan" className="page-tools activity-tools activity-calendar-tools">
        <label className="activity-filter">
          <span className="visually-hidden">Jenis kegiatan</span>
          <select className="pill-select" onChange={(event) => setActivityType(event.target.value)} value={activityType}>
            <option value="">Semua jenis</option>
            {activityTypeChoices.map((choice) => <option key={choice.code} value={choice.code}>{choice.label}</option>)}
            {activityType && !activityTypeChoices.some((choice) => choice.code === activityType) ? (
              <option value={activityType}>{activityType} (nonaktif)</option>
            ) : null}
          </select>
        </label>
        <label className="activity-filter">
          <span className="visually-hidden">Status kegiatan</span>
          <select className="pill-select" onChange={(event) => setStatus(event.target.value)} value={status}>
            <option value="">Semua status</option>
            {activityStatuses.map((key) => <option key={key} value={key}>{activityStatusLabels[key]}</option>)}
          </select>
        </label>
        <label className="activity-filter activity-pic-filter">
          <span className="visually-hidden">Filter PIC</span>
          <input className="pill-select" maxLength={160} onChange={(event) => setPic(event.target.value)} placeholder="PIC" value={pic} />
        </label>
        {canReadStakeholders ? (
          <>
            <label className="search-field activity-stakeholder-search">
              <span className="visually-hidden">Cari stakeholder</span>
              <input onChange={(event) => setStakeholderSearch(event.target.value)} placeholder="Cari stakeholder" type="search" value={stakeholderSearch} />
            </label>
            <label className="activity-filter">
              <span className="visually-hidden">Stakeholder</span>
              <select className="pill-select" onChange={(event) => setStakeholderId(event.target.value)} value={stakeholderId}>
                <option value="">Semua stakeholder</option>
                {stakeholders.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
          </>
        ) : null}
      </section>
      <section aria-labelledby="activity-calendar-title" className="panel activity-calendar-panel">
        <header className="activity-calendar-header">
          <div className="activity-calendar-navigation">
            <button aria-label="Periode sebelumnya" className="tiny-button" onClick={() => navigate(-1)} type="button">‹</button>
            <h2 id="activity-calendar-title">{heading}</h2>
            <button aria-label="Periode berikutnya" className="tiny-button" onClick={() => navigate(1)} type="button">›</button>
            <CtisButton intent="view" icon="clock" onClick={() => setSelectedDate(getJakartaToday())}>Hari Ini</CtisButton>
          </div>
          <div aria-label="Tampilan kalender" className="activity-calendar-view-switch">
            <button aria-pressed={view === "month"} className={view === "month" ? "active" : ""} onClick={() => setView("month")} type="button">Bulan</button>
            <button aria-pressed={view === "week"} className={view === "week" ? "active" : ""} onClick={() => setView("week")} type="button">Minggu</button>
          </div>
        </header>
        {loading ? <LoadingState label="Memuat agenda kalender" lines={4} /> : null}
        {error ? <ErrorState description="Agenda kalender tidak dapat dimuat. Silakan coba kembali." onRetry={() => setRetry((current) => current + 1)} /> : null}
        {!loading && !error && activities.length === 0 ? (
          <EmptyState description="Belum ada kegiatan pada rentang tanggal dan filter ini." title="Agenda kosong" />
        ) : null}
        {!loading && !error ? (
          <div className="activity-calendar-scroll" role="region" tabIndex={0}
            aria-label={`Tabel kalender ${heading}, geser horizontal untuk melihat hari lain`}>
            <p className="activity-calendar-scroll-hint">Geser ke samping untuk melihat hari lainnya.</p>
            <div aria-label={`Kalender ${heading}`} className={`activity-calendar-grid activity-calendar-${view}`}>
            {weekDays.map((day) => <div className="activity-calendar-weekday" key={day}>{day}</div>)}
            {visibleDates.map((date) => {
              const dayEvents = activities.filter((activity) => eventCoversDate(activity, date));
              const today = date === getJakartaToday();
              const isOutsideMonth = view === "month" && date.slice(0, 7) !== currentMonth;
              return (
                <section
                  aria-label={`${new Intl.DateTimeFormat("id-ID", { dateStyle: "full", timeZone: "Asia/Jakarta" }).format(new Date(`${date}T12:00:00Z`))}, ${dayEvents.length} kegiatan`}
                  className={`activity-calendar-day${today ? " is-today" : ""}${isOutsideMonth ? " outside-month" : ""}`}
                  key={date}
                >
                  <button className="activity-calendar-date" onClick={() => { setSelectedDate(date); setView("week"); }} type="button">
                    {Number(date.slice(-2))}
                  </button>
                  <div className="activity-calendar-events">
                    {dayEvents.map((activity) => {
                      const startsOnDate = utcToJakartaDateTime(activity.starts_at).date === date;
                      return (
                        <Link
                          className={`activity-calendar-event activity-status-${activity.status.toLowerCase()}`}
                          href={`/activities/${encodeURIComponent(activity.id)}`}
                          key={activity.id}
                          title={`${activity.title} — ${activityStatusLabels[activity.status as ActivityStatus] ?? activity.status}`}
                        >
                          <time dateTime={activity.starts_at}>{activity.all_day ? "Seharian" : startsOnDate ? formatJakartaDateTime(activity.starts_at, { hour: "2-digit", minute: "2-digit" }) + " WIB" : "Berlanjut"}</time>
                          <span>{activity.title}</span>
                        </Link>
                      );
                    })}
                  </div>
                </section>
              );
            })}
            </div>
          </div>
        ) : null}
      </section>
    </>
  );
}
