import type ExcelJS from "exceljs";

/** User-facing dictionary for the exact headers emitted by the XLSX generators.
 * This describes current validation; it does not change the import contract.
 * Master Data examples are illustrative, not a second reference catalog.
 */
export type GuideKind = "stakeholders" | "activities" | "vm-assets";
type FieldGuide = { label: string; meaning: string; example: string; rule: string };
type FieldDictionary = Readonly<Record<string, FieldGuide>>;

const dictionaries: Record<GuideKind, FieldDictionary> = {
  stakeholders: {
    name: { label: "Nama stakeholder", meaning: "Nama singkat atau nama yang umum digunakan untuk mengenali instansi pada daftar dan dashboard.", example: "Pemkot Contoh", rule: "Maks. 160 karakter. Gunakan nama unik; nama yang sudah terdaftar (non-arsip) tidak diimpor ulang." },
    status: { label: "Status implementasi CTIS", meaning: "Tahap hubungan atau partisipasi stakeholder dalam CTIS, bukan status operasional instansinya.", example: "queued", rule: "Gunakan kode status pada bagian Arti Pilihan di bawah; huruf kecil sesuai pilihan." },
    sector_code: { label: "Sektor IIV", meaning: "Sektor Infrastruktur Informasi Vital (IIV) berdasarkan bidang kegiatan utama organisasi. Berbeda dari Pembina Sektor dan Labeling CTIS.", example: "Administrasi Pemerintahan", rule: "Pilih satu sektor aktif dari Master Data. Lainnya adalah kategori internal CTIS untuk di luar delapan sektor IIV." },
    legal_name: { label: "Nama resmi instansi", meaning: "Nama lengkap/legal organisasi sesuai nomenklatur atau dokumen resminya, bukan nama singkat.", example: "Pemerintah Kota Contoh", rule: "Maks. 200 karakter; kosongkan bila belum diketahui." },
    stakeholder_type: { label: "Jenis organisasi", meaning: "Bentuk atau kategori kelembagaan stakeholder, bukan sektor kegiatan atau kepemilikannya.", example: "PEMERINTAH DAERAH", rule: "Gunakan nama unik jenis organisasi aktif dari Master Data, mis. BUMN / BUMD, SWASTA / KORPORASI, RUMAH SAKIT." },
    ownership_type: { label: "Kepemilikan", meaning: "Kategori kepemilikan atau pengendalian organisasi sesuai Master Data, berbeda dari bentuk kelembagaan.", example: "Nama pilihan Kepemilikan di Master Data", rule: "Pilih satu nilai aktif dari kategori Kepemilikan; jangan mengisi bebas jika tidak ada pada Master Data." },
    industry_subsector: { label: "Subsektor kegiatan", meaning: "Bidang kegiatan yang lebih spesifik di dalam sektor IIV yang dipilih.", example: "Pemerintahan", rule: "Harus merupakan subsektor aktif yang terkait dengan sector_code yang sama." },
    parent_stakeholder_id: { label: "Stakeholder induk", meaning: "Relasi organisasi dengan stakeholder induk yang sudah terdaftar di JUSTCTIS HUB, misalnya unit anak dari instansi induk.", example: "ID internal stakeholder induk yang terdaftar", rule: "Gunakan ID persis, bukan nama instansi. Kosongkan jika tidak memiliki induk atau ID belum diketahui. Induk harus non-arsip." },
    pic_name: { label: "PIC stakeholder", meaning: "Nama person in charge atau penanggung jawab koordinasi stakeholder dalam implementasi CTIS.", example: "PIC Contoh", rule: "Maks. 160 karakter. Isi nama orang, bukan password, nomor telepon, atau alamat email." },
    submitted_at: { label: "Tahun pengajuan", meaning: "Tahun stakeholder mengajukan permohonan untuk mengikuti atau bergabung dengan CTIS.", example: "2025", rule: "Isi tahun 4 digit (YYYY). Tanggal lengkap YYYY-MM-DD pada file lama tetap diterima. Kosongkan jika belum ada pengajuan atau belum diketahui." },
    implemented_at: { label: "Tahun mulai implementasi", meaning: "Tahun stakeholder mulai mengimplementasikan CTIS, yang digunakan untuk pengelompokan pada dashboard.", example: "2026", rule: "Isi tahun 4 digit (YYYY); tidak boleh lebih awal dari tahun pengajuan bila keduanya diisi. Format tanggal lengkap lama juga diterima. Jangan menebak tahun." },
    notes: { label: "Catatan stakeholder", meaning: "Informasi tambahan yang relevan, seperti kendala, kebutuhan pendampingan, atau tindak lanjut koordinasi.", example: "Menunggu jadwal bimbingan teknis.", rule: "Maks. 4.000 karakter. Jangan memasukkan informasi rahasia atau kredensial." },
    pembina_sektor: { label: "Pembina Sektor", meaning: "Unit kerja atau direktorat pembina yang menangani koordinasi stakeholder dalam klasifikasi internal CTIS/BSSN. Bukan sektor IIV.", example: "Direktorat Keamanan Informasi Vital dan Data Strategis", rule: "Gunakan pilihan aktif di Master Data. Boleh kosong. Jika Labeling CTIS juga diisi, keduanya harus sesuai relasi pembinaan." },
    labeling_ctis: { label: "Labeling CTIS", meaning: "Kelompok stakeholder untuk kebutuhan pengelolaan dan pelaporan internal CTIS; berbeda dari sektor IIV maupun subsektor.", example: "Pemerintah Daerah", rule: "Gunakan pilihan aktif di Master Data. Boleh kosong. Jika Pembina Sektor diisi, label harus berada di bawah pembina tersebut." },
  },
  activities: {
    title: { label: "Nama kegiatan", meaning: "Judul kegiatan yang tampil pada daftar kegiatan, agenda, dan kalender.", example: "Rapat Koordinasi CTIS", rule: "Maks. 200 karakter. Gunakan judul yang membedakan kegiatan." },
    activity_type: { label: "Jenis kegiatan", meaning: "Kategori kegiatan untuk membedakan agenda, misalnya bimbingan teknis, koordinasi, atau sosialisasi.", example: "Bimbingan Teknis", rule: "Pilih dari dropdown Jenis Kegiatan aktif di Master Data." },
    starts_at_wib: { label: "Waktu mulai", meaning: "Tanggal dan jam kegiatan dimulai dalam Waktu Indonesia Barat (WIB). Menentukan posisi kegiatan di kalender.", example: "15-12-2026 09.00 WIB", rule: "Format DD-MM-YYYY HH.mm WIB (jam 24 jam). Format lama YYYY-MM-DD HH:mm juga diterima." },
    ends_at_wib: { label: "Waktu selesai", meaning: "Tanggal dan jam kegiatan direncanakan atau tercatat selesai dalam WIB.", example: "15-12-2026 10.30 WIB", rule: "Format sama dengan waktu mulai; jika diisi wajib setelah mulai. Jika kosong, kegiatan tampil pada tanggal mulai saja." },
    pic_name: { label: "PIC kegiatan", meaning: "Nama orang yang bertanggung jawab atas pelaksanaan atau koordinasi kegiatan.", example: "PIC Contoh", rule: "Maks. 160 karakter. Kosongkan jika belum ditentukan; sistem tidak menunjuk PIC otomatis." },
    method: { label: "Metode pelaksanaan", meaning: "Cara kegiatan diselenggarakan: daring, tatap muka, atau gabungan.", example: "OFFLINE", rule: "ONLINE = daring; OFFLINE = tatap muka; HYBRID = gabungan. Boleh kosong jika belum ditetapkan." },
    status: { label: "Status kegiatan", meaning: "Keadaan aktual kegiatan, misalnya terjadwal, berlangsung, selesai, atau dibatalkan.", example: "SCHEDULED", rule: "Gunakan salah satu kode pada bagian Arti Pilihan. Status tidak berubah otomatis mengikuti tanggal." },
    stakeholder_ids: { label: "ID stakeholder terkait", meaning: "ID internal satu atau beberapa stakeholder yang telah terdaftar dan terkait dengan kegiatan.", example: "ID stakeholder 1;ID stakeholder 2 (ganti dengan ID asli)", rule: "Gunakan ID persis dari stakeholder non-arsip. Pisahkan beberapa ID dengan titik koma (;). Jangan isi bersamaan dengan stakeholder_names." },
    stakeholder_names: { label: "Nama stakeholder terkait", meaning: "Nama satu atau beberapa stakeholder peserta atau pihak yang terkait. Lebih mudah digunakan daripada ID.", example: "Instansi Contoh A;Instansi Contoh B", rule: "Nama harus cocok unik dengan stakeholder non-arsip yang sudah terdaftar. Pisahkan dengan titik koma (;), maks. 100 stakeholder. Gunakan kolom ini ATAU stakeholder_ids; keduanya kosong untuk kegiatan tanpa relasi stakeholder." },
    description: { label: "Deskripsi kegiatan", meaning: "Tujuan, agenda, ruang lingkup, atau keterangan mengenai kegiatan yang akan dilaksanakan.", example: "Koordinasi persiapan implementasi CTIS.", rule: "Maks. 8.000 karakter; isi seperlunya." },
    location: { label: "Lokasi / media", meaning: "Tempat fisik kegiatan atau nama platform/media yang digunakan jika daring.", example: "Ruang Rapat Contoh", rule: "Maks. 300 karakter. URL meeting dimasukkan pada meeting_url." },
    meeting_url: { label: "Tautan meeting", meaning: "Alamat tautan rapat daring atau undangan yang relevan dengan kegiatan.", example: "https://meeting.example.invalid/ctis", rule: "Tulis URL HTTP/HTTPS sebagai teks biasa, maks. 2.048 karakter. Jangan gunakan hyperlink Excel, formula, username/password pada URL, atau token rahasia." },
    result_notes: { label: "Catatan hasil kegiatan", meaning: "Ringkasan hasil, keputusan, atau tindak lanjut setelah kegiatan dilaksanakan. Berbeda dari deskripsi rencana.", example: "Tim menyiapkan jadwal asistensi lanjutan.", rule: "Maks. 8.000 karakter. Boleh kosong jika kegiatan belum berlangsung." },
    row_type: { label: "Penanda baris contoh", meaning: "Penanda teknis untuk membedakan baris contoh template dengan data nyata; bukan informasi kegiatan.", example: "Kosong atau DATA", rule: "CONTOH hanya untuk baris contoh dengan judul bawaan. Data nyata: kosong atau DATA. Jangan hanya mengubah salah satu dari penanda/judul contoh." },
  },
  "vm-assets": {
    name: { label: "Nama VM", meaning: "Nama tampilan virtual machine (VM) di inventaris, biasanya menjelaskan fungsi atau layanan yang dijalankan.", example: "VM Aplikasi CTIS Contoh", rule: "Maks. 160 karakter. Bila hostname kosong, nama dipakai untuk identifikasi duplikat pada template baru." },
    hostname: { label: "Hostname", meaning: "Nama host/komputer yang mengidentifikasi VM pada sistem operasi atau jaringan. Bukan nama tampilan layanan dan bukan alamat IP.", example: "ctis-app-01", rule: "Maks. 253 karakter. Disarankan diisi sesuai konfigurasi OS, mis. hasil perintah hostname di Linux. Hostname yang sudah terdaftar ditolak pada impor tanpa asset_code." },
    ip_address: { label: "Alamat IP VM", meaning: "Alamat jaringan IPv4 atau IPv6 yang digunakan untuk mengenali atau mengakses VM.", example: "192.0.2.10", rule: "Satu alamat IP valid; jangan gunakan subnet CIDR, URL, hostname, port, atau daftar beberapa IP." },
    username: { label: "Username VM", meaning: "Nama akun pengguna pada VM untuk kebutuhan pencatatan inventaris, bukan kredensial akun JUSTCTIS HUB.", example: "ctis-operator", rule: "Maks. 160 karakter. Hanya username, tidak boleh disertai password atau secret." },
    operating_system: { label: "Sistem operasi", meaning: "Sistem operasi tamu (guest OS) yang terpasang di VM.", example: "LINUX SERVER", rule: "Pilih kategori OS aktif sesuai Master Data, bukan sistem operasi host fisik." },
    hypervisor: { label: "Hypervisor", meaning: "Platform virtualisasi yang membuat dan menjalankan VM, bukan OS di dalam VM.", example: "VMWARE", rule: "Pilih platform aktif pada Master Data, mis. VMware atau Proxmox jika tersedia." },
    environment: { label: "Lingkungan VM", meaning: "Tujuan penggunaan VM, misalnya production (layanan operasional), lab (uji/analisis), atau sandbox (eksperimen terisolasi).", example: "SANDBOX", rule: "Pilih lingkungan aktif dari Master Data. Tidak otomatis ditentukan dari nama VM." },
    v_cpu: { label: "Jumlah vCPU", meaning: "Jumlah unit CPU virtual yang dialokasikan untuk VM, bukan frekuensi CPU dalam GHz.", example: "4", rule: "Bilangan bulat 1 sampai 4096; isi angka tanpa satuan. Kosongkan jika belum diketahui." },
    ram_gb: { label: "RAM (GB)", meaning: "Kapasitas memori yang dialokasikan kepada VM dalam gigabyte.", example: "8", rule: "Angka positif, maks. 8 digit sebelum desimal dan 2 sesudahnya; gunakan titik desimal (mis. 8.5). Jangan tulis GB atau pemisah ribuan." },
    storage_gb: { label: "Penyimpanan (GB)", meaning: "Kapasitas disk/penyimpanan yang dialokasikan kepada VM dalam gigabyte, bukan sisa ruang kosong.", example: "100", rule: "Angka positif, maks. 8 digit sebelum desimal dan 2 sesudahnya; satuan GB. Ubah TB ke GB sesuai satuan sumber; jangan tulis GB atau pemisah ribuan." },
    status: { label: "Status VM", meaning: "Status inventaris atau keadaan VM yang dicatat operator; bukan hasil monitoring uptime otomatis.", example: "running", rule: "running, maintenance, stopped, atau active. Jika kosong, sistem menyimpan active. Lihat Arti Pilihan." },
    location: { label: "Lokasi VM", meaning: "Lokasi infrastruktur, misalnya pusat data, cluster, atau lokasi host yang menampung VM.", example: "Data Center Contoh / Cluster A", rule: "Maks. 240 karakter; bukan alamat IP VM." },
    owner: { label: "Pemilik / pengelola VM", meaning: "Nama tim, unit kerja, atau pihak yang bertanggung jawab atas aset VM.", example: "Tim CTI Contoh", rule: "Maks. 160 karakter; bukan username login VM." },
    notes: { label: "Catatan VM", meaning: "Keterangan tambahan mengenai fungsi, kondisi, pemeliharaan, atau kebutuhan VM.", example: "Digunakan untuk uji aplikasi internal.", rule: "Maks. 8.000 karakter. Jangan masukkan password, token, private key, atau kredensial." },
    row_type: { label: "Penanda baris contoh", meaning: "Penanda teknis untuk membedakan contoh template dengan data nyata; bukan status VM.", example: "Kosong atau DATA", rule: "CONTOH hanya untuk baris contoh dengan nama bawaan. Data nyata: kosong atau DATA. Jangan hanya mengubah salah satu dari penanda/nama contoh." },
  },
};

const requiredFill = "FFF5DCE0";
const optionalFill = "FFDBE9E4";
const ink = "FF25334B";
const muted = "FF47566B";
const widths = [26, 25, 14, 48, 57];
const combinedWidth = widths.reduce((sum, width) => sum + width, 0);

function fill(color: string): ExcelJS.Fill {
  return { type: "pattern", pattern: "solid", fgColor: { argb: color } };
}
/** Conservative estimate for line wrapping in Calibri 11, including long words. */
function lineCount(text: string, width: number): number {
  const capacity = Math.max(8, Math.floor(width * 0.78));
  return text.split("\n").reduce((sum, paragraph) => sum + Math.max(1, Math.ceil(paragraph.length / capacity)), 0);
}

export function fieldGuideNote(kind: GuideKind, field: string, required: boolean): string {
  const entry = dictionaries[kind][field];
  if (!entry) throw new Error("Missing import field documentation: " + kind + "/" + field);
  return (required ? "WAJIB DIISI. " : "Opsional. ") + entry.label + ": " + entry.meaning + " " + entry.rule + " Lihat sheet Panduan.";
}

export function styleImportHeader(cell: ExcelJS.Cell, kind: GuideKind, field: string, required: boolean) {
  cell.fill = fill(required ? requiredFill : optionalFill);
  cell.font = { name: "Calibri", bold: true, color: { argb: required ? "FF9A4054" : "FF254536" } };
  cell.alignment = { vertical: "middle" };
  cell.note = fieldGuideNote(kind, field, required);
}

const optionNotes: Record<GuideKind, string[]> = {
  stakeholders: [
    "status: interested (Minat) — stakeholder menyatakan minat bergabung dalam CTIS.",
    "status: queued (Antrian) — permohonan telah diajukan dan menunggu tindak lanjut tim internal BSSN.",
    "status: in_progress (Proses) — sudah mengikuti kickoff meeting, namun belum menjalani bimbingan teknis sehingga belum berkontribusi aktif.",
    "status: active (Aktif) — telah menjadi konstituen dan dapat berkontribusi aktif melalui platform CTIS.",
    "status: expired (Kedaluwarsa) — masa berlaku partisipasi stakeholder telah berakhir.",
    "Sektor IIV: Administrasi Pemerintahan; Energi dan Sumber Daya Mineral; Transportasi; Keuangan; Kesehatan; Teknologi Informasi dan Komunikasi; Pangan; Pertahanan. Lainnya adalah kategori tambahan internal CTIS.",
    "Pembina Sektor dan Labeling CTIS adalah klasifikasi internal, bukan pengganti sektor IIV. Contoh label dapat berubah sesuai pengaturan Master Data.",
    "File lama yang memiliki code atau parent_stakeholder_code tetap didukung. Template baru membuat ID otomatis; tidak perlu mengarang kode.",
  ],
  activities: [
    "method: ONLINE = daring; OFFLINE = tatap muka; HYBRID = gabungan daring dan tatap muka.",
    "status: SCHEDULED (Terjadwal) — kegiatan sudah direncanakan dan belum dimulai.",
    "status: ONGOING (Berlangsung) — kegiatan sedang dilaksanakan dan belum selesai.",
    "status: COMPLETED (Selesai) — kegiatan sudah selesai dilaksanakan.",
    "status: CANCELLED (Dibatalkan) — kegiatan dibatalkan atau tidak jadi dilaksanakan.",
    "Status dipilih sesuai kondisi kegiatan, bukan otomatis ditentukan dari tanggal.",
    "Identitas sumber otomatis dari judul, waktu mulai/selesai dan PIC. source_code dan stakeholder_codes eksternal pada file lama tetap didukung.",
  ],
  "vm-assets": [
    "status: running (Running) — VM dicatat sedang berjalan.",
    "status: maintenance (Maintenance) — VM sedang dalam pemeliharaan.",
    "status: stopped (Stopped) — VM dicatat berhenti atau tidak berjalan.",
    "status: active (Aktif) — VM tercatat aktif dalam inventaris. Ini nilai default jika status kosong, bukan bukti uptime real-time.",
    "Template baru membuat kode aset otomatis. Tanpa asset_code, impor menolak hostname yang sudah terdaftar (atau nama jika hostname kosong). Kode inventaris eksternal pada file lama tetap didukung.",
    "Jangan memasukkan password VM, token API, private key, atau kredensial rahasia ke dalam spreadsheet.",
  ],
};

export function addImportFieldGuide(
  workbook: ExcelJS.Workbook,
  kind: GuideKind,
  headers: readonly string[],
  required: readonly string[],
  choices: Readonly<Record<string, readonly string[]>> = {},
) {
  const sheet = workbook.addWorksheet("Panduan", { views: [{ showGridLines: false }] });
  widths.forEach((width, i) => { sheet.getColumn(i + 1).width = width; });
  const moduleName = kind === "stakeholders" ? "STAKEHOLDER" : kind === "activities" ? "KEGIATAN & JADWAL" : "INVENTARIS VM";
  function banner(text: string, color: string, fontColor = ink, bold = false, size = 11) {
    const row = sheet.addRow([text]);
    sheet.mergeCells(row.number, 1, row.number, widths.length);
    const cell = row.getCell(1);
    cell.fill = fill(color);
    cell.font = { name: "Calibri", color: { argb: fontColor }, size, bold };
    cell.alignment = { vertical: "middle", wrapText: true };
    row.height = Math.max(24, lineCount(text, combinedWidth) * (size + 6) + 12);
  }
  banner("JUSTCTIS HUB  /  PANDUAN IMPOR", "FF25334B", "FFFFFFFF", true, 17);
  banner(moduleName + " — arti setiap kolom, contoh dan aturan pengisian", "FFE6EDF7", ink, true, 13);
  banner("Header merah muda = wajib diisi; header hijau muda = opsional. Jangan mengubah nama header. Isi sheet data pertama, bukan sheet Panduan.", "FFF1F5FA");
  banner(kind === "stakeholders"
    ? "Data asli dimulai pada baris 2. Tidak ada baris CONTOH yang diabaikan pada template Stakeholder. Contoh dalam panduan hanya ilustrasi; jangan menyalinnya sebagai data nyata."
    : "Baris 2 (kuning) adalah CONTOH dan tidak diimpor jika kedua penanda tetap cocok. Isi data asli mulai baris 3; row_type kosong atau DATA. Jika memakai baris contoh sebagai data asli, ganti nama/judul contoh DAN kosongkan row_type.", "FFFFF1CE");
  banner(kind === "stakeholders"
    ? "Gunakan nama unik pilihan aktif dari Administrasi > Master Data. ID atau alias yang dikenali juga diterima untuk kolom klasifikasi. Contoh hanya ilustrasi; sesuaikan dengan pilihan aktif."
    : "Gunakan dropdown dan sheet Pilihan Master Data yang berisi pilihan aktif saat unduh. Nama unik, ID, atau alias Master Data yang dikenali diterima untuk kolom referensi. Unduh ulang jika Master Data berubah.", "FFF1F5FA");
  banner("Maksimum 500 baris data dan 2 MB per file. Kosongkan informasi opsional yang belum diketahui (jangan isi tanda strip). Gunakan nilai teks/angka, bukan formula. Lakukan preview sebelum impor; impor data baru tidak menimpa data lama.", "FFF1F5FA");
  banner(kind === "stakeholders"
    ? "Stakeholder: baris invalid atau duplikat dilewati; hanya baris valid dapat diimpor. Jangan mengisi data contoh sebagai data asli."
    : "Kegiatan dan VM: seluruh baris data asli harus valid sebelum impor dapat dilakukan. Jangan memasukkan kredensial rahasia.", "FFE9F2ED");
  sheet.addRow([]).height = 9;
  const header = sheet.addRow(["Kolom (header Excel)", "Nama field", "Pengisian", "Arti / fungsi", "Contoh & aturan pengisian"]);
  header.height = 27;
  header.eachCell(cell => {
    cell.fill = fill("FF344761");
    cell.font = { name: "Calibri", bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
    cell.alignment = { vertical: "middle", wrapText: true };
  });
  for (const [index, field] of headers.entries()) {
    const entry = dictionaries[kind][field];
    if (!entry) throw new Error("Missing import field documentation: " + kind + "/" + field);
    const mandatory = required.includes(field);
    const example = choices[field]?.length ? choices[field][0] : entry.example;
    const values = [field, entry.label, mandatory ? "WAJIB" : "Opsional", entry.meaning, "Contoh: " + example + "\n" + entry.rule];
    const row = sheet.addRow(values);
    row.height = Math.max(42, Math.max(...values.map((value, i) => lineCount(value, widths[i]))) * 16 + 14);
    row.eachCell((cell, column) => {
      cell.fill = fill(column === 3 ? mandatory ? requiredFill : optionalFill : index % 2 === 0 ? "FFF7F9FC" : "FFFFFFFF");
      cell.font = { name: column === 1 ? "Consolas" : "Calibri", bold: column <= 3, size: 11,
        color: { argb: column === 3 ? mandatory ? "FF9A4054" : "FF254536" : column <= 2 ? ink : muted } };
      cell.alignment = { vertical: "top", wrapText: true };
    });
  }
  sheet.addRow([]).height = 9;
  banner("ARTI PILIHAN & KETENTUAN TAMBAHAN", "FF344761", "FFFFFFFF", true, 12);
  for (const line of optionNotes[kind]) banner(line, "FFF1F5FA");
  sheet.views = [{ state: "frozen", ySplit: 2, showGridLines: false }];
  sheet.pageSetup = { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
}
