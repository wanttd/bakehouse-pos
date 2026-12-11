"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Loader2, Printer, Send, Share2 } from "lucide-react";
import type { ShiftSummary } from "@/lib/shift-summary";
import { ShiftReportView } from "./shift-report-view";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/card";
import { PrintPortal } from "@/components/print-portal";
import { downloadBlob, nodeToJpegBlob, shareOrDownloadReport } from "@/lib/capture";
import { formatRupiah, formatSignedRupiah, safeInt } from "@/lib/safe-number";

const PARTS = [
  { n: 1 as const, label: "1. Keuangan & Kas", file: "Bagian-1-Keuangan.jpeg" },
  { n: 2 as const, label: "2. Grafik & Sales", file: "Bagian-2-Penjualan.jpeg" },
  { n: 3 as const, label: "3. Stok & Opname", file: "Bagian-3-Stok-Opname.jpeg" },
  { n: 4 as const, label: "4. Produk & Bayar", file: "Bagian-4-Produk-By-Pembayaran.jpeg" },
];

type PartNumber = 1 | 2 | 3 | 4;
type Tone = "info" | "success" | "error";

type ShareNavigator = Navigator & {
  canShare?: (data?: ShareData) => boolean;
  share?: (data: ShareData) => Promise<void>;
};

export function ReportPartsModal({
  open,
  onClose,
  summary,
  mode,
  brand,
  filenamePrefix,
}: {
  open: boolean;
  onClose: () => void;
  summary: ShiftSummary;
  mode: "FINAL" | "CONSOLIDATED" | "INTERIM";
  brand: { name: string; logoUrl: string | null };
  filenamePrefix: string;
}) {
  const [tab, setTab] = useState<PartNumber>(1);
  const [blobs, setBlobs] = useState<Partial<Record<PartNumber, Blob>>>({});
  const [capturingPart, setCapturingPart] = useState<PartNumber | null>(null);
  const [message, setMessage] = useState("");
  const [tone, setTone] = useState<Tone>("info");

  const ref1 = useRef<HTMLDivElement>(null);
  const ref2 = useRef<HTMLDivElement>(null);
  const ref3 = useRef<HTMLDivElement>(null);
  const ref4 = useRef<HTMLDivElement>(null);
  const refs: Record<PartNumber, React.RefObject<HTMLDivElement | null>> = {
    1: ref1,
    2: ref2,
    3: ref3,
    4: ref4,
  };

  // Reset setiap kali modal dibuka / data berganti.
  useEffect(() => {
    if (!open) return;
    setTab(1);
    setBlobs({});
    setMessage("");
    setCapturingPart(null);
  }, [open, summary]);

  // Lazy capture: hanya bagian yang sedang dilihat yang dirender menjadi .jpeg.
  useEffect(() => {
    if (!open) return;
    if (blobs[tab]) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const node = refs[tab].current;
      if (!node) return;
      setCapturingPart(tab);
      try {
        const blob = await nodeToJpegBlob(node, 0.92, 1.5);
        if (!cancelled) setBlobs((prev) => ({ ...prev, [tab]: blob }));
      } catch {
        if (!cancelled) {
          setTone("error");
          setMessage(`Gagal menyiapkan gambar bagian ${tab}.`);
        }
      } finally {
        if (!cancelled) setCapturingPart(null);
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tab, summary]);

  async function ensureAll(): Promise<Partial<Record<PartNumber, Blob>>> {
    const result = { ...blobs };
    for (const part of PARTS) {
      if (!result[part.n] && refs[part.n].current) {
        try {
          result[part.n] = await nodeToJpegBlob(refs[part.n].current as HTMLElement, 0.92, 1.5);
        } catch {
          // lewati bagian yang gagal
        }
      }
    }
    setBlobs(result);
    return result;
  }

  function buildCaption(): string {
    const byCategory = new Map<string, number>();
    for (const row of summary.productRows) {
      const qty = safeInt(row.soldQty);
      if (qty <= 0) continue;
      const key = row.category && row.category !== "-" ? row.category : "Lainnya";
      byCategory.set(key, (byCategory.get(key) ?? 0) + qty);
    }
    const categoryText =
      byCategory.size === 0
        ? "0"
        : [...byCategory.entries()].map(([category, qty]) => `${category}: ${qty}`).join(" | ");

    const opnameVariance = summary.opnameRows.reduce((acc, row) => acc + safeInt(row.variance), 0);
    const opnameText =
      mode === "INTERIM"
        ? "- (shift berjalan)"
        : `${opnameVariance > 0 ? "+" : ""}${opnameVariance} unit`;

    return [
      `${summary.branch.name} - ${summary.cashier.name}`,
      `Omset net : ${formatRupiah(summary.totals.net)}`,
      `cash : ${formatRupiah(summary.totals.cashSales)} | QRIS : ${formatRupiah(summary.totals.qrisSales)}`,
      `total qty terjual per kategori : ${categoryText}`,
      `selisih kas : ${formatSignedRupiah(summary.totals.variance)}`,
      `total transfer masuk : ${safeInt(summary.totals.transferQty)} pcs`,
      `total pemakaian : ${safeInt(summary.totals.usageQty)} pcs`,
      `selisih stok opname : ${opnameText}`,
      `total pembagian voucher : ${safeInt(summary.shift.vouchersDistributed)} lembar`,
    ].join("\n");
  }

  async function sharePart(part: PartNumber) {
    const blob = blobs[part];
    if (!blob) return;
    const result = await shareOrDownloadReport(
      blob,
      `${filenamePrefix}-${PARTS[part - 1].file}`,
      buildCaption()
    );
    setTone("success");
    setMessage(
      result === "shared"
        ? `Bagian ${part} dibagikan lewat Share Sheet. Pilih Grup Telegram tujuan.`
        : `Bagian ${part} diunduh & ringkasan disalin. Tempel di Grup Telegram.`
    );
  }

  async function shareAll() {
    const all = await ensureAll();
    const files: File[] = [];
    for (const part of PARTS) {
      const blob = all[part.n];
      if (blob) files.push(new File([blob], `${filenamePrefix}-${part.file}`, { type: "image/jpeg" }));
    }
    if (files.length === 0) return;

    const nav = navigator as ShareNavigator;
    if (nav.canShare?.({ files }) && nav.share) {
      try {
        await nav.share({ files, text: buildCaption(), title: "Laporan Shift" });
        setTone("success");
        setMessage("Ketiga bagian dibagikan lewat Share Sheet.");
        return;
      } catch {
        // lanjut fallback unduh
      }
    }

    for (const file of files) downloadBlob(file, file.name);
    try {
      await navigator.clipboard.writeText(buildCaption());
    } catch {
      // clipboard tidak tersedia
    }
    setTone("success");
    setMessage("3 file diunduh & ringkasan disalin. Lampirkan ke Grup Telegram.");
  }

  function downloadPart(part: PartNumber) {
    const blob = blobs[part];
    if (blob) downloadBlob(blob, `${filenamePrefix}-${PARTS[part - 1].file}`);
  }

  async function downloadAll() {
    const all = await ensureAll();
    for (const part of PARTS) {
      const blob = all[part.n];
      if (blob) downloadBlob(blob, `${filenamePrefix}-${PARTS[part.n - 1].file}`);
    }
  }

  const busy = capturingPart !== null;

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title="Laporan (.JPEG) - 4 Bagian"
        description="Setiap bagian adalah file gambar terpisah, siap dikirim ke Grup Telegram."
        size="xl"
      >
        <div className="space-y-3">
          <div className="flex gap-1.5 overflow-x-auto">
            {PARTS.map((part) => (
              <button
                key={part.n}
                type="button"
                onClick={() => setTab(part.n)}
                className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium ${
                  tab === part.n
                    ? "border-brand-600 bg-brand-600 text-white"
                    : "border-stone-200 bg-white text-stone-600"
                }`}
              >
                {part.label}
                {capturingPart === part.n ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : blobs[part.n] ? (
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                ) : null}
              </button>
            ))}
          </div>

          <div className="relative overflow-hidden rounded-xl border border-stone-200 bg-stone-100 p-2">
            <div className="overflow-x-auto">
              {PARTS.map((part) => (
                <div
                  key={part.n}
                  ref={refs[part.n]}
                  className={
                    tab === part.n
                      ? "block w-fit"
                      : "pointer-events-none absolute -left-[10000px] top-0 w-fit"
                  }
                  aria-hidden={tab !== part.n}
                >
                  <ShiftReportView
                    summary={summary}
                    mode={mode}
                    part={part.n}
                    printedAt={new Date()}
                    brand={brand}
                  />
                </div>
              ))}
            </div>
          </div>

          {message ? <Alert tone={tone}>{message}</Alert> : null}

          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={() => sharePart(tab)} disabled={!blobs[tab] || busy}>
              <Send className="h-4 w-4" />
              Kirim Bagian {tab}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => downloadPart(tab)}
              disabled={!blobs[tab] || busy}
            >
              <Download className="h-4 w-4" />
              Unduh Bagian {tab}
            </Button>
            <Button type="button" variant="outline" onClick={shareAll} disabled={busy}>
              <Share2 className="h-4 w-4" />
              Kirim Semua
            </Button>
            <Button type="button" variant="outline" onClick={downloadAll} disabled={busy}>
              <Download className="h-4 w-4" />
              Unduh Semua
            </Button>
            <Button type="button" variant="outline" onClick={() => window.print()}>
              <Printer className="h-4 w-4" />
              Cetak Bagian {tab}
            </Button>
          </div>

          {capturingPart ? (
            <p className="flex items-center gap-1.5 text-xs text-stone-400">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Menyiapkan gambar bagian {capturingPart}...
            </p>
          ) : null}
        </div>
      </Modal>

      {open ? (
        <PrintPortal>
          <div className="print-area hidden print:block">
            <ShiftReportView
              summary={summary}
              mode={mode}
              part={tab}
              printedAt={new Date()}
              brand={brand}
            />
          </div>
        </PrintPortal>
      ) : null}
    </>
  );
}
