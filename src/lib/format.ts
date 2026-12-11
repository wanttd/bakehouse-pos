const WIB = "Asia/Jakarta";

export function formatDateTime(value: Date | string | null | undefined): string {
  if (!value) return "-";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: WIB,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
    .format(date)
    .replace(/\./g, ":");
}

export function formatDate(value: Date | string | null | undefined): string {
  if (!value) return "-";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: WIB,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

export function formatTime(value: Date | string | null | undefined): string {
  if (!value) return "-";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: WIB,
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function wibDateKey(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: WIB,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function wibHour(value: Date | string): number {
  const date = value instanceof Date ? value : new Date(value);
  const hour = new Intl.DateTimeFormat("en-GB", {
    timeZone: WIB,
    hour: "2-digit",
    hour12: false,
  }).format(date);
  return Number(hour) || 0;
}

export function startOfWibDay(dateKey: string): Date {
  // dateKey = YYYY-MM-DD interpreted as WIB midnight (UTC+7)
  return new Date(`${dateKey}T00:00:00+07:00`);
}

export function endOfWibDay(dateKey: string): Date {
  return new Date(`${dateKey}T23:59:59.999+07:00`);
}

export function todayWibKey(): string {
  return wibDateKey(new Date());
}
