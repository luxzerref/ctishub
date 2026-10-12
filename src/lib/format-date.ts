const indonesianDateFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "long",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});

export function formatIndonesianDate(value: Date): string {
  return indonesianDateFormatter.format(value);
}
