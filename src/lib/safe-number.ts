/**
 * Zero-NaN layer. Every numeric value shown in UI, reports or JPEG images
 * must go through these helpers so NaN / Infinity / null / undefined can
 * never leak into the screen or generated report.
 */
export function safeNumber(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function safeInt(value: unknown, fallback = 0): number {
  return Math.trunc(safeNumber(value, fallback));
}

export function safeDiv(a: unknown, b: unknown, fallback = 0): number {
  const denominator = safeNumber(b);
  if (denominator === 0) return fallback;
  return safeNumber(a) / denominator;
}

export function formatRupiah(value: unknown): string {
  return "Rp " + Math.round(safeNumber(value)).toLocaleString("id-ID");
}

export function formatSignedRupiah(value: unknown): string {
  const n = Math.round(safeNumber(value));
  if (n === 0) return "Rp 0";
  return (n > 0 ? "+" : "-") + "Rp " + Math.abs(n).toLocaleString("id-ID");
}

export function formatNumber(value: unknown): string {
  return Math.round(safeNumber(value)).toLocaleString("id-ID");
}

/** Compact label for chart bars: 1.2jt, 450rb, 0 */
export function compactRupiah(value: unknown): string {
  const n = Math.abs(Math.round(safeNumber(value)));
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1).replace(".0", "") + "jt";
  if (n >= 1_000) return (n / 1_000).toFixed(0) + "rb";
  return String(n);
}
