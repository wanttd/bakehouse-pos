import "server-only";
import { prisma } from "./prisma";
import { TELEGRAM_KEYS } from "./constants";

export async function getSetting(key: string): Promise<string> {
  const row = await prisma.setting.findUnique({ where: { key } });
  return row?.value ?? "";
}

export async function setSetting(key: string, value: string) {
  await prisma.setting.upsert({
    where: { key },
    create: { key, value },
    update: { value },
  });
}

export async function getTelegramConfig() {
  const token =
    (await getSetting(TELEGRAM_KEYS.BOT_TOKEN)) || process.env.TELEGRAM_BOT_TOKEN || "";
  const chatId =
    (await getSetting(TELEGRAM_KEYS.CHAT_ID)) || process.env.TELEGRAM_CHAT_ID || "";
  return { token, chatId, configured: Boolean(token && chatId) };
}

export async function getReceiptConfig() {
  const config = await prisma.receiptConfig.findUnique({ where: { id: "global" } });
  if (config) return config;
  return prisma.receiptConfig.create({ data: { id: "global" } });
}

export type StoreProfileData = {
  id: string;
  brandName: string;
  tagline: string | null;
  address: string | null;
  phone: string | null;
  socialMedia: string | null;
  logoDataUrl: string | null;
};

export async function getStoreProfile(): Promise<StoreProfileData> {
  const row = await prisma.storeProfile.findUnique({ where: { id: "global" } });
  return (
    row ?? {
      id: "global",
      brandName: "Malang Strudel Bakehouse",
      tagline: "Oleh-Oleh Khas Malang",
      address: null,
      phone: null,
      socialMedia: null,
      logoDataUrl: null,
    }
  );
}
