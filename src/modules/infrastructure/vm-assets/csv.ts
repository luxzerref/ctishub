/** Safe, small CSV import for VM inventory. Never include credentials. */
export const MAX_VM_CSV_ROWS = 50;
export const MAX_VM_CSV_BYTES = 128 * 1024;
export const VM_CSV_TEMPLATE = "name,hostname,ip_address,status\n";
export const VM_CSV_HEADERS = [
  "asset_code", "name", "hostname", "ip_address", "operating_system",
  "hypervisor", "environment", "v_cpu", "ram_gb", "storage_gb",
  "status", "location", "owner", "notes",
] as const;

export class VmCsvError extends Error {
  constructor(message: string) { super(message); this.name = "VmCsvError"; }
}

/** RFC-4180-style quotes, commas and line breaks, with strict header checks. */
export function parseVmCsv(csv: string): Array<Record<string, unknown>> {
  if (csv.length > MAX_VM_CSV_BYTES) throw new VmCsvError("File CSV terlalu besar (maksimal 128 KB).");
  const text = csv.replace(/^\uFEFF/, "");
  const lines: string[][] = [];
  let cells: string[] = [];
  let field = "";
  let quoted = false;
  const pushRow = () => {
    cells.push(field.trim());
    if (cells.some(value => value !== "")) lines.push(cells);
    cells = [];
    field = "";
    if (lines.length > MAX_VM_CSV_ROWS + 1) {
      throw new VmCsvError("Maksimal 50 VM setiap impor.");
    }
  };
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"') {
      if (quoted && text[i + 1] === '"') { field += '"'; i++; }
      else if (quoted) quoted = false;
      else if (!field) quoted = true;
      else throw new VmCsvError("Format tanda petik CSV tidak valid.");
    } else if (quoted) {
      field += char;
    } else if (char === ",") {
      cells.push(field.trim()); field = "";
    } else if (char === "\r" || char === "\n") {
      pushRow();
      if (char === "\r" && text[i + 1] === "\n") i++;
    } else {
      field += char;
    }
  }
  if (quoted) throw new VmCsvError("Tanda petik CSV belum ditutup.");
  if (field || cells.length) pushRow();
  const headers = lines.shift()?.map(v => v.trim().toLowerCase());
  if (!headers || !headers.includes("name") ||
      new Set(headers).size !== headers.length ||
      headers.some(header => !(VM_CSV_HEADERS as readonly string[]).includes(header))) {
    throw new VmCsvError("Header CSV tidak valid. Gunakan template; wajib name.");
  }
  if (!lines.length) throw new VmCsvError("CSV belum berisi data VM.");
  const seen = new Set<string>();
  return lines.map((values, index) => {
    if (values.length !== headers.length) {
      throw new VmCsvError("Jumlah kolom tidak cocok pada baris " + (index + 2) + ".");
    }
    const record: Record<string, unknown> = {};
    headers.forEach((header, column) => {
      const value = values[column];
      if (value === "") return;
      if (header === "v_cpu") {
        if (!/^\d{1,4}$/.test(value)) {
          throw new VmCsvError("Nilai v_cpu tidak valid pada baris " + (index + 2) + ".");
        }
        record.v_cpu = Number(value);
      } else {
        record[header] = value;
      }
    });
    if (typeof record.name !== "string") {
      throw new VmCsvError("name wajib pada baris " + (index + 2) + ".");
    }
    const uniqueKey = typeof record.asset_code === "string" ? "code:" + record.asset_code.toLowerCase()
      : typeof record.hostname === "string" ? "hostname:" + record.hostname.toLowerCase() : "name:" + record.name.toLowerCase();
    if (seen.has(uniqueKey)) throw new VmCsvError("Identitas VM duplikat pada CSV.");
    seen.add(uniqueKey);
    record.status ??= "running";
    return record;
  });
}
