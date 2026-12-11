import type { ReceiptConfigData, ReceiptData } from "@/components/receipt/receipt-view";
import { DIVIDER_STYLE } from "./constants";
import { formatDateTime } from "./format";
import { formatRupiah } from "./safe-number";

/** Render struk menjadi teks monospace agar struktur tetap rapi di WhatsApp. */
export function receiptToText(config: ReceiptConfigData, data: ReceiptData): string {
  // 28 karakter monospace aman di bubble WhatsApp HP (32 pernah terbungkus).
  const width = 28;
  const divider = (DIVIDER_STYLE[config.dividerStyle] ?? DIVIDER_STYLE.DASH).slice(0, width);

  const center = (value: string) => {
    const text = value || "";
    if (text.length >= width) return text;
    const left = Math.max(0, Math.floor((width - text.length) / 2));
    return " ".repeat(left) + text;
  };

  const row = (label: string, value: string | number) => {
    const right = String(value ?? "");
    if (label.length + 1 + right.length <= width) {
      return label + " ".repeat(width - label.length - right.length) + right;
    }
    return label + "\n" + " ".repeat(Math.max(0, width - right.length)) + right;
  };

  const money = (value: unknown) => formatRupiah(value).replace("Rp ", "");

  const lines: string[] = [];
  lines.push(divider);
  lines.push(center(config.headerTitle));
  if (config.headerSubtitle) lines.push(center(config.headerSubtitle));
  lines.push(center(data.branch.name));
  if (config.showBranchAddress && data.branch.address) lines.push(center(data.branch.address));
  if (config.showBranchPhone && data.branch.phone) lines.push(center(`Telp: ${data.branch.phone}`));
  lines.push(divider);

  if (config.showInvoiceNo) lines.push(row("No. Struk", data.invoiceNo));
  lines.push(row("Tanggal", formatDateTime(data.createdAt)));
  if (config.showCashier) lines.push(row("Kasir", data.cashierName));
  if (config.showCustomerWa && data.customerWhatsapp) {
    lines.push(row("No. WA", data.customerWhatsapp));
  }

  lines.push(divider);
  for (const item of data.items) {
    lines.push(item.productName);
    lines.push(row(`  ${item.qty} x ${money(item.unitPrice)}`, money(item.subtotal)));
  }

  lines.push(divider);
  if (config.showItemCount) {
    lines.push(row("Total Item", `${data.items.reduce((a, i) => a + i.qty, 0)} pcs`));
  }
  lines.push(row("Subtotal", money(data.subtotal)));
  if (data.discountTotal > 0) {
    lines.push(
      row(`Diskon${data.discountLabel ? ` (${data.discountLabel})` : ""}`, "-" + money(data.discountTotal))
    );
  }
  lines.push(row("TOTAL", money(data.total)));

  if (config.showPaymentMethod) {
    lines.push(row(`Bayar (${data.paymentMethod})`, money(data.paidAmount)));
    lines.push(row("Kembali", money(data.changeAmount)));
    if (data.qrisRef) lines.push(row("Ref QRIS", data.qrisRef));
  }

  lines.push(divider);
  for (const line of (config.footerMessage || "").split("\n")) {
    lines.push(center(line));
  }
  if (config.socialMedia) lines.push(center(config.socialMedia));
  lines.push(divider);

  return lines.join("\n");
}
