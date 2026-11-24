/** Small, bounded CSV import for IP whitelist inventory; never auto-approves requests. */
export const MAX_IP_CSV_ROWS = 50;
export const MAX_IP_CSV_BYTES = 128 * 1024;
export const IP_CSV_HEADERS = [
  "ip_cidr", "label", "domain_name", "environment", "purpose", "classification", "notes",
] as const;
export const IP_CSV_TEMPLATE = "ip_cidr,label,domain_name,environment,purpose,classification,notes\n";

export class IpWhitelistCsvError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "IpWhitelistCsvError";
  }
}

/**
 * Parse UTF-8 CSV with quoted commas/newlines. IP is the only required field.
 * Input strings are checked again through parseIpAssetInput on the server.
 */
export function parseIpWhitelistCsv(csv: string): Array<Record<string, string>> {
  if (new TextEncoder().encode(csv).byteLength > MAX_IP_CSV_BYTES) {
    throw new IpWhitelistCsvError("File CSV maksimal 128 KB.");
  }
  const text = csv.replace(/^\uFEFF/, "");
  const lines: string[][] = [];
  let values: string[] = [];
  let field = "";
  let quoted = false;
  const nextRow = () => {
    values.push(field.trim());
    if (values.some(value => value !== "")) lines.push(values);
    values = [];
    field = "";
    if (lines.length > MAX_IP_CSV_ROWS + 1) {
      throw new IpWhitelistCsvError("Maksimal 50 baris IP dalam satu impor.");
    }
  };
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"') {
      if (quoted && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (quoted) {
        quoted = false;
      } else if (field.length === 0) {
        quoted = true;
      } else {
        throw new IpWhitelistCsvError("Format tanda petik CSV tidak valid.");
      }
    } else if (quoted) {
      field += char;
    } else if (char === ",") {
      values.push(field.trim());
      field = "";
    } else if (char === "\r" || char === "\n") {
      nextRow();
      if (char === "\r" && text[i + 1] === "\n") i++;
    } else {
      field += char;
    }
  }
  if (quoted) throw new IpWhitelistCsvError("Tanda petik CSV belum ditutup.");
  if (field || values.length) nextRow();

  const headers = lines.shift()?.map(value => value.trim().toLowerCase());
  if (!headers || !headers.includes("ip_cidr") ||
      new Set(headers).size !== headers.length ||
      headers.some(header => !(IP_CSV_HEADERS as readonly string[]).includes(header))) {
    throw new IpWhitelistCsvError("Header tidak valid. Gunakan template dengan kolom ip_cidr.");
  }
  if (!lines.length) throw new IpWhitelistCsvError("CSV belum berisi daftar IP.");

  const seen = new Set<string>();
  return lines.map((cells, index) => {
    if (cells.length !== headers.length) {
      throw new IpWhitelistCsvError("Jumlah kolom berbeda pada baris " + (index + 2) + ".");
    }
    const record: Record<string, string> = {};
    headers.forEach((header, column) => {
      if (cells[column]) record[header] = cells[column];
    });
    const ip = record.ip_cidr;
    if (!ip) throw new IpWhitelistCsvError("IP/CIDR kosong pada baris " + (index + 2) + ".");
    const key = ip.toLocaleLowerCase("en");
    if (seen.has(key)) throw new IpWhitelistCsvError("Ada IP/CIDR duplikat di CSV: " + ip + ".");
    seen.add(key);
    record.label ??= "IP " + ip;
    return record;
  });
}
