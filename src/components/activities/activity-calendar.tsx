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
import { buildCalendarYear, calendarYearRanges, mergeCalendarActivities } from "@/modules/activities/calendar-year";
import { calendarDayMarker, calendarHolidayCoverage } from "@/modules/activities/calendar-holidays";
import { activityCoversJakartaDate, addCalendarDays, formatJakartaDateTime, getJakartaToday, jakartaDateToUtc, utcToJakartaDateTime } from "@/modules/activities/time";

type CalendarView = "year" | "month" | "week";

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
    if (view === "year") return [];
    if (view === "month") return monthRange(selectedDate);
    const start = mondayOfWeek(selectedDate);
    return Array.from({ length: 7 }, (_, index) => addCalendarDays(start, index));
  }, [selectedDate, view]);

  const selectedYear = selectedDate.slice(0, 4);
  const queryRanges = useMemo(() => view === "year" ? calendarYearRanges(selectedYear) : [{
    from: visibleDates[0], to: addCalendarDays(visibleDates[visibleDates.length - 1], 1),
  }], [view, selectedYear, visibleDates]);
  const yearMonths = useMemo(() => view === "year" && !loading && !error ? buildCalendarYear(selectedYear, activities) : [],
    [view, loading, error, selectedYear, activities]);

  const load = useCallback(async (signal: AbortSignal) => {
    setLoading(true);
    setError(false);
    try {
      const pages = await Promise.all(queryRanges.map(async range => {
        const from = jakartaDateToUtc(range.from);
        const to = jakartaDateToUtc(range.to);
        if (!from || !to) throw new Error("Invalid calendar range.");
        const query = new URLSearchParams({ from: from.toISOString(), to: to.toISOString() });
        if (activityType) query.set("activity_type", activityType);
        if (status) query.set("status", status);
        if (stakeholderId) query.set("stakeholder_id", stakeholderId);
        if (pic.trim()) query.set("pic", pic.trim());
        const response = await fetch(`/api/v1/activities/calendar?${query}`, { cache: "no-store", signal });
        if (!response.ok) throw new Error("Calendar request failed.");
        const result = (await response.json()) as { data: ActivityDto[] };
        return result.data;
      }));
      if (!signal.aborted) setActivities(mergeCalendarActivities(pages));
    } catch {
      if (!signal.aborted) setError(true);
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, [activityType, pic, stakeholderId, status, queryRanges]);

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
    if (view === "year") {
      setSelectedDate(date => String(Number(date.slice(0, 4)) + direction).padStart(4, "0") + "-01-01");
      return;
    }
    const [year, month] = selectedDate.split("-").map(Number);
    const next = new Date(Date.UTC(year, month - 1 + direction, 1));
    setSelectedDate(`${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}-01`);
  }

  const heading = view === "year" ? selectedYear : view === "month"
    ? new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "Asia/Jakarta" })
        .format(new Date(`${selectedDate}T12:00:00Z`))
    : `${new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", timeZone: "Asia/Jakarta" }).format(new Date(`${visibleDates[0]}T12:00:00Z`))} – ${new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" }).format(new Date(`${visibleDates[6]}T12:00:00Z`))}`;
  const currentMonth = selectedDate.slice(0, 7);
  const todayDate = getJakartaToday();
  const monthLabel = (date: string) => new Intl.DateTimeFormat("id-ID", { month: "long", timeZone: "Asia/Jakarta" }).format(new Date(date + "T12:00:00Z"));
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
            <button aria-pressed={view === "year"} className={view === "year" ? "active" : ""} onClick={() => setView("year")} type="button">Tahun</button>
            <button aria-pressed={view === "month"} className={view === "month" ? "active" : ""} onClick={() => setView("month")} type="button">Bulan</button>
            <button aria-pressed={view === "week"} className={view === "week" ? "active" : ""} onClick={() => setView("week")} type="button">Minggu</button>
          </div>
        </header>
        <div className="activity-calendar-legend" aria-label="Arti warna kalender">
          {activityStatuses.map(key => <span key={key}><i aria-hidden="true" className={"calendar-status-dot calendar-status-" + key.toLowerCase()} />{activityStatusLabels[key]}</span>)}
          <span><i aria-hidden="true" className="calendar-holiday-marker" />Akhir pekan / libur nasional</span>
          <span><i aria-hidden="true" className="calendar-holiday-marker calendar-leave-marker" />Cuti bersama</span>
          <span><i aria-hidden="true" className="calendar-today-marker" />Hari ini</span>
        </div>
        {!(view === "year" ? calendarHolidayCoverage(selectedYear) : visibleDates.every(date => calendarHolidayCoverage(date.slice(0, 4)))) ? (
          <p className="activity-calendar-holiday-note">Daftar libur resmi tersedia untuk 2024–2027. Di luar cakupan tersebut, hanya akhir pekan yang ditandai.</p>
        ) : null}
        {loading ? <LoadingState label="Memuat agenda kalender" lines={4} /> : null}
        {error ? <ErrorState description="Agenda kalender tidak dapat dimuat. Silakan coba kembali." onRetry={() => setRetry((current) => current + 1)} /> : null}
        {!loading && !error && activities.length === 0 ? (
          <EmptyState description="Belum ada kegiatan pada rentang tanggal dan filter ini." title="Agenda kosong" />
        ) : null}
        {!loading && !error && view === "year" ? (
          <div className="activity-calendar-year-body">
            <div className="activity-calendar-year-summary">
              <strong>{activities.length.toLocaleString("id-ID")} kegiatan pada {selectedYear}</strong>
              <span>Klik bulan untuk tampilan bulanan atau tanggal untuk minggu terkait. Angka kecil menunjukkan jumlah agenda pada hari itu.</span>
            </div>
            <div className="activity-calendar-year-grid" aria-label={"Kalender tahun " + selectedYear}>
              {yearMonths.map(month => (
                <section className="activity-calendar-year-month" key={month.firstDate}>
                  <button type="button" className="activity-calendar-year-month-title"
                    onClick={() => { setSelectedDate(month.firstDate); setView("month"); }}
                    aria-label={"Buka " + monthLabel(month.firstDate) + ", " + month.total + " kegiatan"}>
                    <strong>{monthLabel(month.firstDate)}</strong><small>{month.total.toLocaleString("id-ID")} kegiatan</small>
                  </button>
                  <div className="activity-calendar-year-days">
                    {weekDays.map((day, index) => <span className={"activity-calendar-year-weekday" + (index >= 5 ? " is-weekend" : "")} key={day}>{day}</span>)}
                    {Array.from({ length: month.offset }, (_, index) => <span aria-hidden="true" key={"blank-" + index} />)}
                    {month.days.map(day => {
                      const label = new Intl.DateTimeFormat("id-ID", { dateStyle: "full", timeZone: "Asia/Jakarta" }).format(new Date(day.date + "T12:00:00Z"));
                      const marker = calendarDayMarker(day.date);
                      const summary = label + (marker ? ", " + marker.label : "") + ", " + day.total + " kegiatan" + (day.statuses.length ? ", " + day.statuses.map(key => activityStatusLabels[key]).join(", ") : "");
                      return <button type="button" key={day.date} aria-label={summary} title={summary}
                        aria-current={day.date === todayDate ? "date" : undefined}
                        className={"activity-calendar-year-day" + (marker ? " is-holiday holiday-" + marker.kind : "") + (day.total ? " has-events" : "") + (day.date === todayDate ? " is-today" : "")}
                        onClick={() => { setSelectedDate(day.date); setView("week"); }}>
                        <span>{Number(day.date.slice(-2))}</span>
                        {day.total ? <span className="activity-calendar-year-count">{day.total}</span> : null}
                        <span className="activity-calendar-year-dots" aria-hidden="true">
                          {day.statuses.map(key => <i className={"calendar-status-dot calendar-status-" + key.toLowerCase()} key={key} />)}
                        </span>
                      </button>;
                    })}
                  </div>
                </section>
              ))}
            </div>
            <p className="activity-calendar-year-note">Total tahunan menghitung setiap kegiatan satu kali. Kegiatan lintas hari atau bulan dapat terlihat pada beberapa tanggal dan bulan.</p>
          </div>
        ) : null}
        {!loading && !error && view !== "year" ? (
          <div className="activity-calendar-scroll" role="region" tabIndex={0}
            aria-label={`Tabel kalender ${heading}, geser horizontal untuk melihat hari lain`}>
            <p className="activity-calendar-scroll-hint">Geser ke samping untuk melihat hari lainnya.</p>
            <div aria-label={`Kalender ${heading}`} className={`activity-calendar-grid activity-calendar-${view}`}>
            {weekDays.map((day, index) => <div className={"activity-calendar-weekday" + (index >= 5 ? " is-weekend" : "")} key={day}>{day}</div>)}
            {visibleDates.map((date) => {
              const dayEvents = activities.filter((activity) => eventCoversDate(activity, date));
              const today = date === todayDate;
              const marker = calendarDayMarker(date);
              const isOutsideMonth = view === "month" && date.slice(0, 7) !== currentMonth;
              return (
                <section
                  aria-label={`${new Intl.DateTimeFormat("id-ID", { dateStyle: "full", timeZone: "Asia/Jakarta" }).format(new Date(`${date}T12:00:00Z`))}${marker ? ", " + marker.label : ""}, ${dayEvents.length} kegiatan`}
                  className={`activity-calendar-day${marker ? " is-holiday holiday-" + marker.kind : ""}${today ? " is-today" : ""}${isOutsideMonth ? " outside-month" : ""}`}
                  key={date}
                >
                  <button className="activity-calendar-date" aria-current={today ? "date" : undefined} title={marker?.label} onClick={() => { setSelectedDate(date); setView("week"); }} type="button">
                    {Number(date.slice(-2))}
                  </button>
                  {marker && marker.kind !== "weekend" ? <span className="activity-calendar-holiday-label" title={marker.label}>{marker.label}</span> : null}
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
