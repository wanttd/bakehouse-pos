"use client";

import { useEffect, useRef, useState } from "react";
import { Download, FileText, Loader2, Printer, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { PrintPortal } from "@/components/print-portal";
import { downloadBlob, nodeToJpegBlob, shareOrDownloadReport } from "@/lib/capture";
import { formatDateTime } from "@/lib/format";
import { USAGE_LABEL } from "@/lib/constants";
import { safeInt } from "@/lib/safe-number";

export type StockInvoiceData = {
  invoiceNo: string;
  type: "IN" | "OUT";
  createdAt: Date | string;
  branch: { name: string; code: string; address?: string | null; phone?: string | null };
  shiftId: string;
  shiftCode?: string | null;
  officerName: string;
  items: { productName: string; qty: number }[];
  note?: string | null;
  reference?: string | null;
  category?: string | null;
};

export function StockInvoiceView({
  invoice,
  brand,
}: {
  invoice: StockInvoiceData;
  brand: { name: string; logoUrl: string | null };
}) {
  const isIn = invoice.type === "IN";
  const totalQty = invoice.items.reduce((a, i) => a + safeInt(i.qty), 0);

  return (
    <div
      className="bg-white p-6 text-stone-900"
      style={{ width: 700, fontFamily: "ui-sans-serif, system-ui, sans-serif" }}
    >
      <div className="flex items-start justify-between gap-3 border-b-2 border-stone-800 pb-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {brand.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={brand.logoUrl}
              alt={brand.name}
              className="h-11 w-11 shrink-0 rounded-lg border border-stone-200 bg-white object-contain p-0.5"
            />
          ) : null}
          <div className="min-w-0">
            <p className="truncate text-[16px] font-extrabold tracking-tight">
              {brand.name.toUpperCase()}
            </p>
            <p className="text-[10px] text-stone-500">
              {invoice.branch.name} ({invoice.branch.code})
            </p>
            {invoice.branch.address ? (
              <p className="text-[9px] text-stone-400">{invoice.branch.address}</p>
            ) : null}
            {invoice.branch.phone ? (
              <p className="text-[9px] text-stone-400">Telp: {invoice.branch.phone}</p>
            ) : null}
          </div>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[13px] font-bold">
            {isIn ? "INVOICE TRANSFER STOK MASUK" : "INVOICE PEMAKAIAN BARANG"}
          </p>
          <p className="mt-1 font-mono text-[11px] font-semibold">{invoice.invoiceNo}</p>
          <p className="text-[10px] text-stone-500">{formatDateTime(invoice.createdAt)} WIB</p>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-x-8 gap-y-1 text-[10.5px]">
        <div className="flex justify-between gap-2 border-b border-dotted border-stone-200 py-0.5">
          <span className="text-stone-500">Cabang</span>
          <span className="font-medium">{invoice.branch.name}</span>
        </div>
        <div className="flex justify-between gap-2 border-b border-dotted border-stone-200 py-0.5">
          <span className="text-stone-500">Kode Cabang</span>
          <span className="font-medium">{invoice.branch.code}</span>
        </div>
        <div className="flex justify-between gap-2 border-b border-dotted border-stone-200 py-0.5">
          <span className="text-stone-500">ID Shift</span>
          <span className="font-mono font-medium">
            {invoice.shiftCode ?? invoice.shiftId.slice(0, 14) + "..."}
          </span>
        </div>
        <div className="flex justify-between gap-2 border-b border-dotted border-stone-200 py-0.5">
          <span className="text-stone-500">Petugas Input</span>
          <span className="font-medium">{invoice.officerName}</span>
        </div>
      </div>

      <table className="mt-3 w-full text-[10.5px]">
        <thead>
          <tr className="bg-stone-100 text-left text-stone-600">
            <th className="w-8 px-1.5 py-1 font-semibold">No</th>
            <th className="py-1 font-semibold">SKU / Produk</th>
            <th className="w-24 py-1 text-right font-semibold">Kuantitas</th>
            <th className="w-20 py-1 text-right font-semibold">Satuan</th>
          </tr>
        </thead>
        <tbody>
          {invoice.items.map((item, index) => (
            <tr key={index} className="border-b border-stone-100">
              <td className="px-1.5 py-1">{index + 1}</td>
              <td className="py-1 pr-2">{item.productName}</td>
              <td className="py-1 text-right font-semibold tabular-nums">
                {isIn ? "+" : "-"}
                {safeInt(item.qty)}
              </td>
              <td className="py-1 text-right text-stone-500">pcs</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-stone-300 font-bold">
            <td colSpan={2} className="py-1">
              Total
            </td>
            <td className="py-1 text-right tabular-nums">
              {isIn ? "+" : "-"}
              {totalQty}
            </td>
            <td className="py-1 text-right text-stone-500">pcs</td>
          </tr>
        </tfoot>
      </table>

      <div className="mt-3 rounded-lg border border-stone-200 bg-stone-50 p-2.5 text-[10px]">
        <p className="font-semibold text-stone-600">Catatan Mutasi</p>
        <p className="mt-0.5 text-stone-500">
          {isIn
            ? invoice.reference
              ? `Referensi surat jalan: ${invoice.reference}`
              : "Penerimaan barang dari pusat / dapur produksi."
            : `Kategori: ${USAGE_LABEL[invoice.category ?? ""] ?? invoice.category ?? "Pemakaian internal"}`}
        </p>
        {invoice.note ? <p className="mt-0.5 text-stone-500">{invoice.note}</p> : null}
      </div>

      <div className="mt-6 grid grid-cols-2 gap-8 text-center text-[10px]">
        <div>
          <p className="text-stone-500">Petugas Input</p>
          <div className="mt-10 border-t border-stone-400 pt-1 font-semibold">
            {invoice.officerName}
          </div>
        </div>
        <div>
          <p className="text-stone-500">Super Admin</p>
          <div className="mt-10 border-t border-stone-400 pt-1 font-semibold">Teddy</div>
        </div>
      </div>

      <p className="mt-4 border-t border-stone-200 pt-1.5 text-center text-[8.5px] text-stone-400">
        Dokumen ini dihasilkan otomatis oleh {brand.name} POS &middot; {formatDateTime(new Date())} WIB
      </p>
    </div>
  );
}

export function StockInvoiceButton({
  invoice,
  brand,
}: {
  invoice: StockInvoiceData;
  brand: { name: string; logoUrl: string | null };
}) {
  const [open, setOpen] = useState(false);
  const [blob, setBlob] = useState<Blob | null>(null);
  const reportRef = useRef<HTMLDivElement>(null);
  const filename = `Invoice-${invoice.invoiceNo.replace(/[^A-Za-z0-9]+/g, "-")}.jpeg`;

  useEffect(() => {
    if (!open) return;
    setBlob(null);
    let cancelled = false;
    const timer = setTimeout(async () => {
      if (!reportRef.current) return;
      try {
        const result = await nodeToJpegBlob(reportRef.current, 0.95, 2.5);
        if (!cancelled) setBlob(result);
      } catch {
        // biarkan tombol unduh disabled
      }
    }, 450);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open]);

  async function share() {
    if (!blob) return;
    await shareOrDownloadReport(
      blob,
      filename,
      `Invoice ${invoice.invoiceNo} - ${invoice.branch.name}`
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-8 items-center gap-1 rounded-lg border border-sky-200 px-2 text-[11px] font-medium text-sky-700 hover:bg-sky-50"
      >
        <FileText className="h-3 w-3 shrink-0" />
        Cetak Ulang Invoice (.JPEG)
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={`Invoice ${invoice.invoiceNo}`}
        description={invoice.type === "IN" ? "Transfer Stok Masuk" : "Pemakaian Barang"}
        size="xl"
      >
        <div className="space-y-3">
          <div className="overflow-x-auto rounded-xl border border-stone-200 bg-stone-100 p-2">
            <div ref={reportRef} className="w-fit">
              <StockInvoiceView invoice={invoice} brand={brand} />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              onClick={() => blob && downloadBlob(blob, filename)}
              disabled={!blob}
            >
              <Download className="h-4 w-4" />
              Unduh (.JPEG)
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => window.print()}
              disabled={!blob}
            >
              <Printer className="h-4 w-4" />
              Cetak / Print
            </Button>
            <Button type="button" variant="outline" onClick={share} disabled={!blob}>
              <Share2 className="h-4 w-4" />
              Bagikan (.JPEG)
            </Button>
          </div>
          {!blob ? (
            <p className="flex items-center gap-1.5 text-xs text-stone-400">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Menyiapkan invoice resolusi tinggi...
            </p>
          ) : null}
        </div>
      </Modal>

      {open ? (
        <PrintPortal>
          <div className="print-area hidden print:block">
            <StockInvoiceView invoice={invoice} brand={brand} />
          </div>
        </PrintPortal>
      ) : null}
    </>
  );
}
