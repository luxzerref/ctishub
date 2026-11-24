/** Calendar-day reminders for formal NDA records, not merely linked PDF files. */
export function jakartaToday(now = new Date()): string {
  // WIB is UTC+07:00 throughout the year; NDA dates are PostgreSQL DATE values.
  return new Date(now.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function ndaExpiryReminder(
  expiresAt: string | null,
  now = new Date(),
): { level: "expired" | "soon"; days: number; message: string } | null {
  if (!expiresAt) return null;
  const date = expiresAt.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const expiration = Date.parse(date + "T00:00:00Z");
  const today = Date.parse(jakartaToday(now) + "T00:00:00Z");
  if (!Number.isFinite(expiration)) return null;
  const days = Math.round((expiration - today) / 86_400_000);
  if (days < 0) return {
    level: "expired", days,
    message: "NDA sudah kedaluwarsa sejak " + date + ". Periksa perpanjangan atau pembaruan persetujuan.",
  };
  if (days > 30) return null;
  return {
    level: "soon", days,
    message: days === 0 ? "NDA berakhir hari ini. Tinjau perpanjangan."
      : "NDA akan berakhir dalam " + days + " hari (" + date + ").",
  };
}
