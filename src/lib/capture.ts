"use client";

import { toJpeg } from "html-to-image";

export async function nodeToJpegBlob(
  node: HTMLElement,
  quality = 0.95,
  pixelRatio = 2
): Promise<Blob> {
  const dataUrl = await toJpeg(node, {
    quality,
    pixelRatio,
    backgroundColor: "#ffffff",
    skipFonts: true,
  });
  const res = await fetch(dataUrl);
  return res.blob();
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

type ShareNavigator = Navigator & {
  canShare?: (data?: ShareData) => boolean;
  share?: (data: ShareData) => Promise<void>;
};

/**
 * PRD v5: Laporan .JPEG dikirim ke Grup Telegram TANPA Bot API.
 * - Android/iOS: Native Share Sheet (pilih Telegram lalu grup tujuan).
 * - Desktop: unduh otomatis + salin ringkasan + buka Telegram Web.
 */
export async function shareOrDownloadReport(
  blob: Blob,
  filename: string,
  caption: string
): Promise<"shared" | "downloaded"> {
  const file = new File([blob], filename, { type: "image/jpeg" });
  const nav = navigator as ShareNavigator;

  if (nav.canShare?.({ files: [file] }) && nav.share) {
    try {
      await nav.share({ files: [file], text: caption, title: "Laporan Shift" });
      return "shared";
    } catch {
      // dibatalkan pengguna -> fallback unduh
    }
  }

  window.open("https://web.telegram.org/", "_blank", "noopener,noreferrer");
  downloadBlob(blob, filename);
  try {
    await navigator.clipboard.writeText(caption);
  } catch {
    // clipboard tidak tersedia
  }
  return "downloaded";
}

/** Struk WA: unduh .jpeg lalu langsung buka ruang chat nomor tujuan. */
export function downloadAndOpenWhatsapp(
  blob: Blob,
  filename: string,
  whatsappNumber: string,
  message: string
) {
  const chatWindow = window.open(
    `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`,
    "_blank",
    "noopener,noreferrer"
  );
  downloadBlob(blob, filename);
  return chatWindow;
}
