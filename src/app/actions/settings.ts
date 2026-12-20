"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/access";
import { getTelegramConfig, setSetting } from "@/lib/settings";
import { TELEGRAM_KEYS } from "@/lib/constants";
import { safeInt } from "@/lib/safe-number";

export type SettingsState = { ok?: boolean; error?: string; message?: string };

function text(formData: FormData, key: string, fallback = ""): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : fallback;
}

function bool(formData: FormData, key: string): boolean {
  const value = formData.get(key);
  return value === "on" || value === "true";
}

function nullable(formData: FormData, key: string): string | null {
  const value = text(formData, key).trim();
  return value ? value : null;
}

export async function saveReceiptConfigAction(
  _prev: SettingsState,
  formData: FormData
): Promise<SettingsState> {
  await requireAdmin();

  const paperWidth = safeInt(formData.get("paperWidth")) === 80 ? 80 : 58;
  const dividerStyle = ["DASH", "DOUBLE", "STAR"].includes(text(formData, "dividerStyle"))
    ? text(formData, "dividerStyle")
    : "DASH";
  const fontSize = text(formData, "fontSize") === "COMPACT" ? "COMPACT" : "NORMAL";
  const headerTitle = text(formData, "headerTitle").trim() || "MALANG STRUDEL BAKEHOUSE";
  const footerMessage =
    text(formData, "footerMessage").trim() || "Terima Kasih Atas Kunjungan Anda";

  const data = {
    paperWidth,
    dividerStyle,
    fontSize,
    showLogo: bool(formData, "showLogo"),
    logoUrl: nullable(formData, "logoUrl"),
    headerTitle,
    headerSubtitle: nullable(formData, "headerSubtitle"),
    showBranchAddress: bool(formData, "showBranchAddress"),
    showBranchPhone: bool(formData, "showBranchPhone"),
    showInvoiceNo: bool(formData, "showInvoiceNo"),
    showCashier: bool(formData, "showCashier"),
    showCustomerWa: bool(formData, "showCustomerWa"),
    showPaymentMethod: bool(formData, "showPaymentMethod"),
    showItemCount: bool(formData, "showItemCount"),
    footerMessage,
    socialMedia: nullable(formData, "socialMedia"),
    showQr: bool(formData, "showQr"),
    qrUrl: nullable(formData, "qrUrl"),
  };

  await prisma.receiptConfig.upsert({
    where: { id: "global" },
    create: { id: "global", ...data },
    update: data,
  });

  revalidatePath("/settings");
  revalidatePath("/pos");
  revalidatePath("/transactions");
  return { ok: true, message: "Pengaturan tampilan struk disimpan." };
}

export async function saveTelegramAction(
  _prev: SettingsState,
  formData: FormData
): Promise<SettingsState> {
  await requireAdmin();
  const token = text(formData, "botToken").trim();
  const chatId = text(formData, "chatId").trim();
  await setSetting(TELEGRAM_KEYS.BOT_TOKEN, token);
  await setSetting(TELEGRAM_KEYS.CHAT_ID, chatId);
  revalidatePath("/settings");
  return { ok: true, message: "Konfigurasi Telegram disimpan." };
}

export async function testTelegramAction(): Promise<SettingsState> {
  await requireAdmin();
  const { token, chatId, configured } = await getTelegramConfig();
  if (!configured) {
    return { error: "Bot Token dan Chat ID belum diisi." };
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: "Tes koneksi MS POS - Malang Strudel Bakehouse berhasil.",
      }),
    });
    const json = (await res.json().catch(() => null)) as { ok?: boolean; description?: string } | null;
    if (!res.ok || !json?.ok) {
      return { error: json?.description || "Telegram menolak pesan tes." };
    }
    return { ok: true, message: "Pesan tes berhasil dikirim ke grup Telegram." };
  } catch {
    return { error: "Koneksi ke Telegram gagal." };
  }
}

export async function saveBranchAction(
  _prev: SettingsState,
  formData: FormData
): Promise<SettingsState> {
  await requireAdmin();
  const id = text(formData, "id");
  const name = text(formData, "name").trim();
  const code = text(formData, "code").trim().toUpperCase();
  const address = nullable(formData, "address");
  const phone = nullable(formData, "phone");
  const isActive = bool(formData, "isActive");
  const isSelectable = bool(formData, "isSelectable");

  if (!name || !code) return { error: "Nama dan kode cabang wajib diisi." };

  const duplicate = await prisma.branch.findFirst({
    where: { code, ...(id ? { id: { not: id } } : {}) },
  });
  if (duplicate) return { error: "Kode cabang sudah dipakai." };

  if (id) {
    await prisma.branch.update({
      where: { id },
      data: { name, code, address, phone, isActive, isSelectable },
    });
  } else {
    await prisma.branch.create({
      data: { name, code, address, phone, isActive, isSelectable },
    });
  }

  revalidatePath("/settings");
  revalidatePath("/select-branch");
  return { ok: true, message: id ? "Cabang diperbarui." : "Cabang baru ditambahkan." };
}

export async function saveProductAction(
  _prev: SettingsState,
  formData: FormData
): Promise<SettingsState> {
  await requireAdmin();
  const id = text(formData, "id");
  const name = text(formData, "name").trim();
  const category = text(formData, "category").trim() || "Lainnya";
  const price = safeInt(formData.get("price"));
  const isActive = bool(formData, "isActive");

  if (!name) return { error: "Nama produk wajib diisi." };
  if (price < 0) return { error: "Harga tidak boleh negatif." };

  if (id) {
    await prisma.product.update({ where: { id }, data: { name, category, price, isActive } });
  } else {
    await prisma.product.create({ data: { name, category, price, isActive } });
  }

  revalidatePath("/settings");
  revalidatePath("/pos");
  return { ok: true, message: id ? "Produk diperbarui." : "Produk baru ditambahkan." };
}

export async function saveDiscountAction(
  _prev: SettingsState,
  formData: FormData
): Promise<SettingsState> {
  await requireAdmin();
  const id = text(formData, "id");
  const name = text(formData, "name").trim();
  const type = text(formData, "type") === "NOMINAL" ? "NOMINAL" : "PERCENT";
  const value = safeInt(formData.get("value"));
  const minSpend = safeInt(formData.get("minSpend"));
  const productId = text(formData, "productId") || null;
  const isActive = bool(formData, "isActive");

  if (!name) return { error: "Nama promo wajib diisi." };
  if (value < 0) return { error: "Nilai promo tidak boleh negatif." };
  if (type === "PERCENT" && value > 100) return { error: "Persentase maksimal 100%." };
  if (minSpend < 0) return { error: "Minimal belanja tidak boleh negatif." };

  const data = { name, type, value, minSpend, productId, isActive };
  if (id) {
    await prisma.discount.update({ where: { id }, data });
  } else {
    await prisma.discount.create({ data });
  }

  revalidatePath("/settings");
  revalidatePath("/pos");
  return { ok: true, message: id ? "Promo diperbarui." : "Promo baru ditambahkan." };
}
