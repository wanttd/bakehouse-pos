"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/access";

export type ProfileState = { ok?: boolean; error?: string; message?: string };

export async function saveStoreProfileAction(
  _prev: ProfileState,
  formData: FormData
): Promise<ProfileState> {
  await requireAdmin();

  const brandName = String(formData.get("brandName") || "").trim();
  const tagline = String(formData.get("tagline") || "").trim() || null;
  const address = String(formData.get("address") || "").trim() || null;
  const phone = String(formData.get("phone") || "").trim() || null;
  const socialMedia = String(formData.get("socialMedia") || "").trim() || null;
  const removeLogo = String(formData.get("removeLogo") || "") === "true";
  const logoInput = String(formData.get("logoDataUrl") || "").trim();
  const logoDataUrl = removeLogo ? null : logoInput || null;

  if (!brandName) return { error: "Nama brand toko wajib diisi." };
  if (logoDataUrl && !logoDataUrl.startsWith("data:image/")) {
    return { error: "Format logo tidak valid." };
  }
  if (logoDataUrl && logoDataUrl.length > 3_000_000) {
    return { error: "Logo terlalu besar. Gunakan gambar yang lebih kecil." };
  }

  await prisma.storeProfile.upsert({
    where: { id: "global" },
    create: {
      id: "global",
      brandName,
      tagline,
      address,
      phone,
      socialMedia,
      logoDataUrl,
    },
    update: { brandName, tagline, address, phone, socialMedia, logoDataUrl },
  });

  // Brand identity is reflected on receipts (thermal & WhatsApp JPEG).
  await prisma.receiptConfig.upsert({
    where: { id: "global" },
    create: {
      id: "global",
      headerTitle: brandName.toUpperCase(),
      headerSubtitle: tagline,
      logoUrl: logoDataUrl,
      showLogo: Boolean(logoDataUrl),
      socialMedia,
    },
    update: {
      headerTitle: brandName.toUpperCase(),
      headerSubtitle: tagline,
      logoUrl: logoDataUrl,
      showLogo: Boolean(logoDataUrl),
      socialMedia,
    },
  });

  revalidatePath("/settings");
  revalidatePath("/login");
  revalidatePath("/register");
  revalidatePath("/pos");
  return { ok: true, message: "Profil toko & brand berhasil disimpan." };
}
