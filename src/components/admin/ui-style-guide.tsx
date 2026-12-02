"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { AdminNoticeDialog } from "@/components/admin/admin-notice-dialog";
import { DashboardPastelBar, DashboardPastelPanelHeading } from "@/components/dashboard/dashboard-pastel-components";
import { dashboardSectorIcons } from "@/components/dashboard/dashboard-category-visual";
import { MasterDataBadge } from "@/components/stakeholders/master-data-badge";
import { accentOptions, densityOptions, defaultAppearance, parseAppearance } from "@/components/theme/appearance-preferences";
import { masterBadgeTones } from "@/modules/reference/master-data-style";
import { CtisActionLink, CtisButton, CtisFormSection, CtisIconButton, type CtisActionIntent } from "@/components/ui/ctis-actions";
import { CtisTableView, type CtisTableViewMode } from "@/components/ui/ctis-table-view";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Icon, type IconName } from "@/components/ui/icon";
import { LoadingState } from "@/components/ui/loading-state";

const sections = [
  { id: "guide-theme", name: "Tema & warna", icon: "sun" },
  { id: "guide-type", name: "Tipografi & ukuran", icon: "file" },
  { id: "guide-actions", name: "Tombol & ikon", icon: "grid" },
  { id: "guide-badges", name: "Badge & status", icon: "layers" },
  { id: "guide-dashboard", name: "KPI & grafik", icon: "chart" },
  { id: "guide-table", name: "Tabel & kartu", icon: "users" },
  { id: "guide-form", name: "Formulir & file", icon: "pencil" },
  { id: "guide-dialogs", name: "Dialog & notifikasi", icon: "bell" },
  { id: "guide-states", name: "Loading, empty & error", icon: "activity" },
] as const satisfies readonly { id: string; name: string; icon: IconName }[];

const actions: readonly { name: string; intent: CtisActionIntent; icon: IconName; detail: string }[] = [
  { name: "Tambah", intent: "save", icon: "plus", detail: "Data baru" },
  { name: "Simpan", intent: "save", icon: "check-circle", detail: "Konfirmasi perubahan" },
  { name: "Lihat", intent: "view", icon: "eye", detail: "Detail atau preview" },
  { name: "Edit", intent: "edit", icon: "pencil", detail: "Ubah data" },
  { name: "Impor", intent: "import", icon: "upload", detail: "Pemrosesan file" },
  { name: "Unduh", intent: "view", icon: "download", detail: "Ekspor atau file" },
  { name: "Arsip", intent: "archive", icon: "archive", detail: "Bukan hapus permanen" },
  { name: "Pulihkan", intent: "save", icon: "refresh-cw", detail: "Kembali dari arsip" },
  { name: "Hapus", intent: "danger", icon: "trash", detail: "Tindakan permanen" },
  { name: "Batal", intent: "neutral", icon: "x", detail: "Batalkan proses" },
];

function SamplePanel({ id, title, description, icon, children, className = "" }: {
  id: string; title: string; description: string; icon: IconName; children: ReactNode; className?: string;
}) {
  return <section className={`panel guide-panel ${className}`} id={id} aria-labelledby={id + "-heading"}>
    <DashboardPastelPanelHeading id={id + "-heading"} title={title} description={description} icon={icon} />
    <div className="guide-panel-body">{children}</div>
  </section>;
}

/** The topbar is the single owner of appearance. Observe the resolved root
 * attributes to label the live preview; never reset or write preferences here. */
function AppearanceSample() {
  const [current, setCurrent] = useState({ ...defaultAppearance, resolved: "light" });
  useEffect(() => {
    const root = document.documentElement;
    const update = () => setCurrent({
      ...parseAppearance({ mode: root.dataset.themePreference, accent: root.dataset.accent, density: root.dataset.density }),
      resolved: root.dataset.theme === "dark" ? "dark" : "light",
    });
    update();
    const observer = new MutationObserver(update);
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme", "data-theme-preference", "data-accent", "data-density"] });
    return () => observer.disconnect();
  }, []);
  return <SamplePanel id="guide-theme" title="01 / Tema & warna" description="Satu pengaturan tampilan untuk seluruh aplikasi." icon="sun">
    <p className="guide-note">Gunakan ikon Pengaturan tampilan (roda gigi) pada topbar untuk menguji Light, Dark, Sistem, delapan aksen menu dan tiga kepadatan. Katalog ini langsung mengikuti tema aktif; warna aksi dan status tidak mengikuti aksen.</p>
    <div className="guide-theme-current" role="status">
      <Icon name={current.resolved === "dark" ? "moon" : "sun"} />
      <div><strong>{current.mode === "system" ? "Sistem" : current.resolved === "dark" ? "Dark" : "Light"} · {accentOptions.find(item => item.value === current.accent)?.label}</strong>
        <small>Mode efektif: {current.resolved} · {densityOptions.find(item => item.value === current.density)?.label}</small></div>
    </div>
    <h3>Aksen menu</h3>
    <div className="guide-swatch-grid">
      {accentOptions.map(item => <div key={item.value} className="guide-swatch">
        <span className={`theme-accent-dot theme-accent-dot--${item.value}`} aria-hidden="true" />
        <span>{item.label}{current.accent === item.value ? " (aktif)" : ""}</span>
      </div>)}
    </div>
    <h3>Permukaan &amp; teks</h3>
    <div className="guide-swatch-grid">
      {([
        ["Panel", "--ctis-ui-surface"], ["Input / raised", "--ctis-ui-surface-raised"],
        ["Teks utama", "--ctis-ui-text"], ["Teks sekunder", "--ctis-ui-secondary"],
        ["Border", "--ctis-ui-border"], ["Aksen aktif", "--ctis-ui-accent"],
      ] as const).map(([label, variable]) => <div className="guide-swatch" key={variable}>
        <span className="guide-color-tile" style={{ background: `var(${variable})` }} aria-hidden="true" />
        <span>{label}</span><code>{variable}</code>
      </div>)}
    </div>
  </SamplePanel>;
}

function TypographySample() {
  return <SamplePanel id="guide-type" title="02 / Tipografi & ukuran" description="Pertahankan identitas retro dan keterbacaan." icon="file">
    <div className="guide-type-display">
      <div><small>Chakra Petch · 28–36 px</small><strong className="guide-page-title">JUDUL HALAMAN</strong></div>
      <div><small>Chakra Petch · 17 px</small><strong className="guide-panel-title">Judul panel</strong></div>
      <div><small>Space Grotesk · 14 px</small><p className="guide-body-text">Informasi, tabel, formulir dan navigasi yang mudah dibaca.</p></div>
      <div><small>DM Mono · data teknis</small><code>192.0.2.10 · vm-contoh-01</code></div>
    </div>
    <div className="guide-metrics">
      <span>Grid spacing <b>4 px</b></span>
      <span>Radius input <b>8 px</b></span>
      <span>Radius panel <b>12 px</b></span>
      <span>Radius dialog <b>16 px</b></span>
      <span>Ikon <b>18 px</b></span>
      <span>Target sentuh <b>44 px</b></span>
    </div>
    <p className="guide-note">Tinggi kontrol mengikuti kepadatan: Ringkas 37 px / Normal 42 px / Lapang 49 px. Ini target V3; ukuran komponen legacy disamakan secara bertahap.</p>
  </SamplePanel>;
}

function StatusSample() {
  return <SamplePanel id="guide-badges" title="04 / Badge & status" description="Status bisnis berbeda dari warna kategori Master Data." icon="layers">
    <h3>Stakeholder</h3>
    <div className="guide-flow">
      {([["active", "Aktif"], ["in_progress", "Proses"], ["queued", "Antrian"], ["interested", "Minat"], ["expired", "Kedaluwarsa"]] as const).map(([status, label]) =>
        <span key={status} className={`status-chip stakeholder-badge stakeholder-badge-${status}`}>{label}</span>)}
    </div>
    <h3>Kegiatan</h3>
    <div className="guide-flow">
      {([["scheduled", "Terjadwal"], ["ongoing", "Berlangsung"], ["completed", "Selesai"], ["cancelled", "Dibatalkan"]] as const).map(([status, label]) =>
        <span key={status} className={`status-chip activity-status activity-status-${status}`}>{label}</span>)}
    </div>
    <h3>Inventaris VM</h3>
    <div className="guide-flow">
      {([["running", "Running"], ["maintenance", "Maintenance"], ["stopped", "Stopped"], ["unknown", "Tidak diketahui"]] as const).map(([status, label]) =>
        <span key={status} className={`status-chip vm-status-${status}`}>{label}</span>)}
    </div>
    <h3>Master Data / kategori</h3>
    <div className="guide-flow">{masterBadgeTones.map(tone => <MasterDataBadge key={tone.value} label={tone.label} tone={tone.value} />)}</div>
  </SamplePanel>;
}

const demoRows = [
  { id: "demo-01", name: "Instansi Contoh A", category: "Transportasi", tone: "transport", status: "active", label: "Aktif" },
  { id: "demo-02", name: "Instansi Contoh B", category: "Keuangan", tone: "finance", status: "queued", label: "Antrian" },
  { id: "demo-03", name: "Instansi Contoh C", category: "Kesehatan", tone: "health", status: "active", label: "Aktif" },
] as const;

function TableSample({ notify }: { notify: (message: string) => void }) {
  const [view, setView] = useState<CtisTableViewMode>("table");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [descending, setDescending] = useState(false);
  const [page, setPage] = useState(1);
  const rows = demoRows.filter(row => (status === "all" || row.status === status) &&
    (row.name + " " + row.category).toLocaleLowerCase("id-ID").includes(query.trim().toLocaleLowerCase("id-ID")))
    .sort((a, b) => a.name.localeCompare(b.name, "id-ID") * (descending ? -1 : 1));
  const pages = Math.max(1, Math.ceil(rows.length / 2));
  const shownPage = Math.min(page, pages);
  const visible = rows.slice((shownPage - 1) * 2, shownPage * 2);
  const sortName = () => { setDescending(value => !value); setPage(1); };
  return <section className="panel guide-panel stakeholder-panel" id="guide-table" aria-labelledby="guide-table-heading">
    <div className="panel-head">
      <div className="stakeholder-table-heading">
        <span className="stakeholder-table-heading-icon" aria-hidden="true"><Icon name="users" /></span>
        <div><h2 id="guide-table-heading">06 / Tabel &amp; kartu</h2><p>{rows.length} data dummy sesuai filter · 2 baris per halaman</p></div>
      </div>
      <CtisButton intent="save" icon="plus" onClick={() => notify("Simulasi Tambah: tidak ada data yang dibuat.")}>Tambah</CtisButton>
    </div>
    <div className="guide-panel-body guide-table-tools">
      <label className="field">Cari data
        <input value={query} placeholder="Nama atau kategori..." onChange={event => { setQuery(event.target.value); setPage(1); }} />
      </label>
      <label className="field">Status
        <select value={status} onChange={event => { setStatus(event.target.value); setPage(1); }}>
          <option value="all">Semua status</option><option value="active">Aktif</option><option value="queued">Antrian</option>
        </select>
      </label>
      <CtisButton intent="neutral" icon="refresh-cw" onClick={() => { setQuery(""); setStatus("all"); setDescending(false); setPage(1); }}>Reset filter</CtisButton>
    </div>
    <CtisTableView className="table-wrap ctis-mobile-table-wrap" view={view} onViewChange={setView}
      cardControls={<div className="ctis-table-view-sort" role="group" aria-label="Urutkan data dummy">
        <button type="button" aria-pressed onClick={sortName}>Nama {descending ? "↓" : "↑"}</button>
      </div>}>
      <table className="data-table stakeholder-table ctis-mobile-card-table">
        <thead><tr><th scope="col">No.</th><th scope="col" aria-sort={descending ? "descending" : "ascending"}><button type="button" className="guide-sort" onClick={sortName}>Nama {descending ? "↓" : "↑"}</button></th><th scope="col">Kategori</th><th scope="col">Status</th><th scope="col">Aksi</th></tr></thead>
        <tbody>{visible.map((row, index) => <tr key={row.id}>
          <td data-label="No.">{(shownPage - 1) * 2 + index + 1}</td>
          <td data-label="Nama" className="td-primary"><strong>{row.name}</strong><small>Data simulasi</small></td>
          <td data-label="Kategori"><MasterDataBadge label={row.category} tone={row.tone} /></td>
          <td data-label="Status"><span className={`status-chip stakeholder-badge stakeholder-badge-${row.status}`}>{row.label}</span></td>
          <td data-label="Aksi"><div className="stakeholder-row-actions">
            <CtisIconButton label={"Lihat " + row.name} intent="view" icon="eye" onClick={() => notify("Simulasi Lihat: " + row.name)} />
            <CtisIconButton label={"Edit " + row.name} intent="edit" icon="pencil" onClick={() => notify("Simulasi Edit: " + row.name)} />
            <CtisIconButton label={"Arsipkan " + row.name} intent="archive" icon="archive" onClick={() => notify("Simulasi Arsip: tidak ada perubahan data.")} />
          </div></td>
        </tr>)}</tbody>
      </table>
    </CtisTableView>
    {!visible.length ? <EmptyState title="Tidak ada data yang sesuai" description="Ubah pencarian atau filter status." /> : null}
    <nav className="stakeholder-pagination guide-pagination" aria-label="Halaman data dummy">
      <span>Halaman {shownPage} dari {pages}</span>
      <div className="stakeholder-pagination-controls">
        <CtisButton disabled={shownPage <= 1} intent="neutral" icon="arrow-left" onClick={() => setPage(shownPage - 1)}>Sebelumnya</CtisButton>
        <CtisButton disabled={shownPage >= pages} intent="neutral" icon="arrow-right" onClick={() => setPage(shownPage + 1)}>Berikutnya</CtisButton>
      </div>
    </nav>
  </section>;
}

function FormSample({ notify }: { notify: (message: string) => void }) {
  const [filename, setFilename] = useState("");
  const [error, setError] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const id = useId();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get("demo_name") ?? "").trim();
    if (!name) { setError("Nama wajib diisi."); return; }
    setError("");
    notify("Simulasi Simpan berhasil. Tidak ada data yang dikirim atau disimpan.");
  }
  const reset = () => { formRef.current?.reset(); setFilename(""); setError(""); };
  return <section id="guide-form" aria-labelledby="guide-form-heading" className="panel guide-panel ctis-form-panel">
    <div className="panel-head"><div><h2 id="guide-form-heading">07 / Formulir &amp; file</h2><p>Kontrol asli, validasi lokal, tanpa API atau upload.</p></div></div>
    <form className="form-grid ctis-form-layout guide-form" onSubmit={submit} ref={formRef} noValidate>
      <CtisFormSection title="Identitas utama" description="Tanda bintang berarti wajib diisi." icon="building" />
      <label className="field"><span>Nama <span className="guide-required" aria-hidden="true">*</span></span>
        <input name="demo_name" required placeholder="Masukkan nama contoh" aria-invalid={!!error} aria-describedby={error ? id + "-error" : undefined} onChange={() => setError("")} />
        {error ? <small className="guide-required" id={id + "-error"} role="alert">{error}</small> : null}
      </label>
      <label className="field">Status
        <select defaultValue="queued"><option value="queued">Antrian</option><option value="active">Aktif</option></select>
      </label>
      <label className="field">Tanggal
        <input type="date" defaultValue="2026-12-15" />
      </label>
      <label className="field">Field nonaktif
        <input disabled value="Tidak dapat diubah" readOnly />
      </label>
      <CtisFormSection title="Informasi tambahan" description="Isian opsional dan contoh pemilih file." icon="file" />
      <label className="field guide-form-wide">Catatan (opsional)
        <textarea rows={3} placeholder="Isi jika diperlukan..." />
      </label>
      <label className="field guide-form-wide">File contoh (XLSX / CSV)
        <input type="file" accept=".xlsx,.csv" onChange={event => setFilename(event.target.files?.[0]?.name ?? "")} />
        <small>{filename ? "Dipilih: " + filename : "Belum ada file."} File tidak dibaca atau diunggah.</small>
      </label>
      <fieldset className="guide-form-wide guide-fieldset"><legend>Contoh pilihan</legend>
        <label><input type="checkbox" defaultChecked /> Tampilkan data</label>
        <label><input type="radio" name="demo_method" defaultChecked /> Online</label>
        <label><input type="radio" name="demo_method" /> Offline</label>
      </fieldset>
      <div className="form-actions guide-form-wide">
        <CtisButton intent="neutral" icon="x" onClick={reset}>Batal / Reset</CtisButton>
        <CtisButton intent="save" icon="check-circle" type="submit">Simpan simulasi</CtisButton>
      </div>
    </form>
  </section>;
}

export function UiStyleGuide() {
  const [notice, setNotice] = useState({ error: "", feedback: "" });
  const confirm = useRef<HTMLDialogElement>(null);
  const confirmTitle = useId();
  const confirmDescription = useId();
  const notify = (feedback: string) => setNotice({ error: "", feedback });
  const previewAction = (name: string, intent: CtisActionIntent) => {
    if (intent === "danger") { confirm.current?.showModal(); return; }
    notify("Simulasi " + name + ": tidak ada data operasional yang diubah.");
  };
  return <div className="ui-style-guide">
    <div className="guide-intro">
      <div><strong>V3 · FOUNDATION / COMPONENT CATALOG</strong><p>Seluruh data adalah ilustrasi. Tombol, filter, kartu, validasi, dan modal hanya simulasi lokal. Tidak ada pembacaan data operasional, pengiriman file, atau perubahan database.</p></div>
      <CtisActionLink href="/admin" icon="arrow-left" intent="view">Kembali ke Administrasi</CtisActionLink>
    </div>
    <nav className="guide-nav" aria-label="Bagian UI Style Guide">
      {sections.map(item => <a key={item.id} href={"#" + item.id}><Icon name={item.icon} />{item.name}</a>)}
    </nav>
    <div className="guide-two-col"><AppearanceSample /><TypographySample /></div>
    <SamplePanel id="guide-actions" title="03 / Tombol & ikon" description="Intent semantik tidak bergantung pada warna menu." icon="grid">
      <div className="guide-action-grid">
        {actions.map(action => <div className="guide-action-sample" key={action.name}>
          <CtisButton intent={action.intent} icon={action.icon} onClick={() => previewAction(action.name, action.intent)}>{action.name}</CtisButton>
          <CtisIconButton label={"Contoh " + action.name} icon={action.icon} intent={action.intent} onClick={() => previewAction(action.name, action.intent)} />
          <small>{action.detail}</small>
        </div>)}
      </div>
      <div className="guide-flow">
        <CtisButton intent="save" busy>Memproses…</CtisButton>
        <CtisButton intent="view" disabled icon="eye">Nonaktif</CtisButton>
        <CtisActionLink intent="view" icon="arrow-right" href="#guide-table">Tautan contoh</CtisActionLink>
      </div>
    </SamplePanel>
    <div className="guide-two-col">
      <StatusSample />
      <SamplePanel id="guide-dashboard" title="05 / KPI & grafik" description="Komponen grafik yang juga digunakan pada dashboard." icon="chart">
        <div className="dashboard-vm-kpis">
          <div><strong>24</strong><span>Aktif (contoh)</span></div>
          <div><strong>40</strong><span>Total (contoh)</span></div>
        </div>
        <ul className="dashboard-ctis-label-bars dashboard-pastel-bars">
          {([{ name: "Pemerintahan", count: 18, tone: "government" }, { name: "Transportasi", count: 12, tone: "transport" }, { name: "Keuangan", count: 10, tone: "finance" }] as const).map(row =>
            <DashboardPastelBar key={row.tone} name={row.name} count={row.count} maximum={40}
              visual={{ tone: row.tone, icon: dashboardSectorIcons[row.tone] }} unit="data contoh" />)}
        </ul>
      </SamplePanel>
    </div>
    <TableSample notify={notify} />
    <FormSample notify={notify} />
    <SamplePanel id="guide-dialogs" title="08 / Dialog & notifikasi" description="Konfirmasi harus menjelaskan dampak. Semua tindakan di sini simulasi." icon="bell">
      <div className="guide-notices">
        <div className="guide-notice guide-notice--save"><Icon name="check-circle" /><div><strong>Berhasil</strong><p>Contoh pemberitahuan berhasil menyimpan.</p></div></div>
        <div className="guide-notice guide-notice--archive"><Icon name="clock" /><div><strong>Perhatian</strong><p>Periksa data sebelum melanjutkan.</p></div></div>
        <div className="guide-notice guide-notice--danger"><Icon name="ban" /><div><strong>Gagal</strong><p>Contoh kesalahan validasi.</p></div></div>
        <div className="guide-notice guide-notice--view"><Icon name="file" /><div><strong>Informasi</strong><p>Tidak ada data operasional yang diproses.</p></div></div>
      </div>
      <div className="guide-flow">
        <CtisButton intent="save" icon="check-circle" onClick={() => notify("Contoh dialog berhasil.")}>Dialog berhasil</CtisButton>
        <CtisButton intent="danger" icon="ban" onClick={() => setNotice({ error: "Contoh pesan gagal. Tidak ada proses server.", feedback: "" })}>Dialog gagal</CtisButton>
        <CtisButton intent="archive" icon="archive" onClick={() => confirm.current?.showModal()}>Konfirmasi tindakan</CtisButton>
      </div>
      <dialog ref={confirm} className="admin-notice-dialog guide-confirm-dialog" aria-labelledby={confirmTitle} aria-describedby={confirmDescription}>
        <div className="admin-notice-body">
          <span className="admin-notice-icon admin-notice-error" aria-hidden="true"><Icon name="archive" /></span>
          <h2 id={confirmTitle}>Konfirmasi simulasi</h2>
          <p id={confirmDescription}>Pada modul nyata, tindakan arsip atau hapus memiliki konsekuensi berbeda. Dialog ini tidak mengubah data apa pun.</p>
          <div className="guide-flow">
            <CtisButton intent="neutral" onClick={() => confirm.current?.close()} autoFocus>Batal</CtisButton>
            <CtisButton intent="archive" onClick={() => { confirm.current?.close(); notify("Simulasi konfirmasi selesai."); }}>Lanjut simulasi</CtisButton>
          </div>
        </div>
      </dialog>
    </SamplePanel>
    <SamplePanel id="guide-states" title="09 / Loading, empty & error" description="Keadaan antarmuka menggunakan komponen asli." icon="activity">
      <div className="guide-state-grid">
        <div><h3>Loading</h3><LoadingState label="Contoh memuat data" lines={3} /></div>
        <div><h3>Data kosong</h3><EmptyState title="Belum ada data" description="Data contoh belum tersedia." action={{ label: "Tambah contoh", onClick: () => notify("Simulasi tambah data.") }} /></div>
        <div><h3>Error</h3><ErrorState description="Contoh kendala koneksi." onRetry={() => notify("Simulasi coba lagi.")} /></div>
      </div>
    </SamplePanel>
    <AdminNoticeDialog error={notice.error} feedback={notice.feedback} onDismiss={() => setNotice({ error: "", feedback: "" })} />
  </div>;
}
