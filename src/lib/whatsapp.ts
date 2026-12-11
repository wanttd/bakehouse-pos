export function normalizeWhatsapp(input: string): string {
  let digits = (input || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0")) digits = "62" + digits.slice(1);
  else if (digits.startsWith("8")) digits = "62" + digits;
  else if (digits.startsWith("62")) {
    // already international
  } else if (digits.startsWith("+62")) {
    digits = digits.slice(1);
  }
  return digits;
}

export function isValidWhatsapp(input: string): boolean {
  const normalized = normalizeWhatsapp(input);
  if (!/^62\d{8,13}$/.test(normalized)) return false;
  return normalized.length >= 10 && normalized.length <= 15;
}

export function displayWhatsapp(input: string): string {
  const n = normalizeWhatsapp(input);
  if (!n) return "-";
  return "+" + n;
}
