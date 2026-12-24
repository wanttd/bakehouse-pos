"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  TriangleAlert,
} from "lucide-react";
import type { ShiftSummary } from "@/lib/shift-summary";
import { closeShiftAction } from "@/app/actions/shift";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Alert, Card } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import { formatRupiah, formatSignedRupiah, safeInt } from "@/lib/safe-number";

export function CloseShiftClient({ summary }: { summary: ShiftSummary }) {
  const router = useRouter();
  const [actualModal, setActualModal] = useState("");
  const [actualSales, setActualSales] = useState("");
  const [vouchers, setVouchers] = useState("0");
  const [voucherNote, setVoucherNote] = useState("");
  const [physical, setPhysical] = useState<Record<string, string>>(() =>
    Object.fromEntries(summary.opnameRows.map((r) => [r.productId, String(safeInt(r.systemStock))]))
  );
  const [varianceNotes, setVarianceNotes] = useState<Record<string, string>>({});
  const [varianceOpen, setVarianceOpen] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const modalNum = safeInt(actualModal);
  const salesNum = safeInt(actualSales);
  const totalActual = modalNum + salesNum;
  const variance = totalActual - summary.totals.expectedCash;
  const blocked = summary.pendingRequests > 0;

  const rowsWithVariance = summary.opnameRows.map((r) => {
    const phys = safeInt(physical[r.productId]);
    return { ...r, phys, variance: phys - safeInt(r.systemStock) };
  });
  const varianceCount = rowsWithVariance.filter((r) => r.variance !== 0).length;
  const varianceRows = rowsWithVariance.filter((r) => r.variance !== 0);
  const varianceWithoutNote = varianceRows.filter(
    (r) => !(varianceNotes[r.productId] ?? "").trim()
  );

  function submit() {
    setError("");
    if (blocked) {
      setError(
        "Tutup shift diblokir: masih ada pengajuan koreksi transaksi/stok yang menunggu keputusan Teddy."
      );
      return;
    }
    if (varianceRows.length > 0 && varianceWithoutNote.length > 0) {
      setError(
        `Keterangan selisih wajib diisi: ${varianceWithoutNote.map((r) => r.productName).join(", ")}`
      );
      setVarianceOpen(true);
      return;
    }

    startTransition(async () => {
      const fd = new FormData();
      fd.set("shiftId", summary.shift.id);
      fd.set("actualModalCash", String(modalNum));
      fd.set("actualCashSales", String(salesNum));
      fd.set("vouchers", String(safeInt(vouchers)));
      fd.set("voucherNote", voucherNote);
      for (const row of rowsWithVariance) {
        fd.set(`physical_${row.productId}`, String(row.phys));
        fd.set(`note_${row.productId}`, varianceNotes[row.productId] ?? "");
      }

      const res = await closeShiftAction({}, fd);
      if (res.error) {
        setError(res.error);
        return;
      }
      setConfirmOpen(false);
      router.push(res.shiftId ? `/select-branch?report=${res.shiftId}` : "/select-branch");
    });
  }

  return (
    <div className="space-y-4">
      <Card className="space-y-3 p-4">
        <div className="grid grid-cols-2 gap-2 text-sm">
          <div className="rounded-xl bg-stone-50 px-3 py-2">
            <p className="text-xs text-stone-500">Modal Awal Sistem</p>
            <p className="font-semibold">{formatRupiah(summary.shift.openingCash)}</p>
          </div>
          <div className="rounded-xl bg-stone-50 px-3 py-2">
            <p className="text-xs text-stone-500">Penjualan Cash</p>
            <p className="font-semibold">{formatRupiah(summary.totals.cashSales)}</p>
          </div>
          <div className="rounded-xl bg-stone-50 px-3 py-2">
            <p className="text-xs text-stone-500">Penjualan QRIS</p>
            <p className="font-semibold">{formatRupiah(summary.totals.qrisSales)}</p>
          </div>
          <div className="rounded-xl bg-stone-50 px-3 py-2">
            <p className="text-xs text-stone-500">Expected Cash</p>
            <p className="font-semibold">{formatRupiah(summary.totals.expectedCash)}</p>
          </div>
        </div>

        <div>
          <Label htmlFor="actual-modal">Uang Fisik Modal di Laci (Rp)</Label>
          <Input
            id="actual-modal"
            inputMode="numeric"
            value={actualModal}
            onChange={(e) => setActualModal(e.target.value.replace(/\D/g, ""))}
            placeholder="0"
          />
        </div>
        <div>
          <Label htmlFor="actual-sales">Uang Fisik Sales Tunai di Laci (Rp)</Label>
          <Input
            id="actual-sales"
            inputMode="numeric"
            value={actualSales}
            onChange={(e) => setActualSales(e.target.value.replace(/\D/g, ""))}
            placeholder="0"
          />
        </div>

        <div className="grid grid-cols-3 gap-2 rounded-xl border border-stone-200 p-3 text-center text-sm">
          <div>
            <p className="text-[11px] font-medium text-stone-500">Total Fisik</p>
            <p className="font-bold">{formatRupiah(totalActual)}</p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-stone-500">Expected</p>
            <p className="font-bold">{formatRupiah(summary.totals.expectedCash)}</p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-stone-500">Selisih Kas</p>
            <p
              className={`font-bold ${
                variance === 0 ? "text-emerald-700" : variance > 0 ? "text-amber-700" : "text-rose-700"
              }`}
            >
              {formatSignedRupiah(variance)}
            </p>
          </div>
        </div>
      </Card>

      <Card className="space-y-3 p-4">
        <div>
          <Label htmlFor="vouchers">Jumlah Voucher Dibagikan (Lembar)</Label>
          <Input
            id="vouchers"
            inputMode="numeric"
            value={vouchers}
            onChange={(e) => setVouchers(e.target.value.replace(/\D/g, ""))}
            placeholder="0"
          />
        </div>
        <div>
          <Label htmlFor="voucher-note">Catatan / Jenis Voucher (opsional)</Label>
          <Input
            id="voucher-note"
            value={voucherNote}
            onChange={(e) => setVoucherNote(e.target.value)}
            placeholder="Contoh: Voucher Diskon Kunjungan Berikutnya"
          />
        </div>
      </Card>

      <Card className="space-y-3 p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm font-semibold text-stone-900">Konfirmasi Sisa Stok (Stok Opname)</p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="w-full shrink-0 whitespace-nowrap sm:w-auto"
            onClick={() =>
              setPhysical(
                Object.fromEntries(
                  summary.opnameRows.map((r) => [r.productId, String(safeInt(r.systemStock))])
                )
              )
            }
          >
            <RefreshCw className="h-4 w-4 shrink-0" />
            Samakan dengan Stok Sistem
          </Button>
        </div>

        {summary.opnameRows.map((row) => {
          const phys = safeInt(physical[row.productId]);
          const rowVariance = phys - safeInt(row.systemStock);
          return (
            <div key={row.productId} className="rounded-xl border border-stone-100 p-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="line-clamp-2 text-sm font-medium leading-snug text-stone-900">
                    {row.productName}
                  </p>
                  <p className="text-xs text-stone-500">
                    Awal {row.initialStock} &middot; Masuk {row.transferredIn} &middot; Pakai{" "}
                    {row.usageQty} &middot; Sales {row.soldQty} &middot; Sistem{" "}
                    <b>{row.systemStock}</b>
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    rowVariance === 0
                      ? "bg-emerald-100 text-emerald-700"
                      : rowVariance > 0
                        ? "bg-amber-100 text-amber-700"
                        : "bg-rose-100 text-rose-700"
                  }`}
                >
                  {rowVariance === 0 ? "0" : rowVariance > 0 ? `+${rowVariance}` : rowVariance}
                </span>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setPhysical((p) => ({ ...p, [row.productId]: String(Math.max(0, phys - 1)) }))
                  }
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-stone-200 text-stone-600"
                  aria-label="Kurangi"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <Input
                  id={`physical-${row.productId}`}
                  inputMode="numeric"
                  value={physical[row.productId] ?? "0"}
                  onChange={(e) =>
                    setPhysical((p) => ({
                      ...p,
                      [row.productId]: e.target.value.replace(/\D/g, ""),
                    }))
                  }
                  className="h-10 w-20 text-center"
                />
                <button
                  type="button"
                  onClick={() => setPhysical((p) => ({ ...p, [row.productId]: String(phys + 1) }))}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-stone-200 text-stone-600"
                  aria-label="Tambah"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>
          );
        })}

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-stone-50 px-3 py-2 text-xs text-stone-600">
          <span>
            Total Sistem: <b>{summary.opnameRows.reduce((a, r) => a + safeInt(r.systemStock), 0)}</b>
          </span>
          <span>
            Total Fisik: <b>{rowsWithVariance.reduce((a, r) => a + r.phys, 0)}</b>
          </span>
          <span className={varianceCount > 0 ? "text-rose-700" : "text-emerald-700"}>
            {varianceCount > 0 ? `${varianceCount} item selisih` : "Semua sesuai"}
          </span>
        </div>
      </Card>

      {blocked ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          <p className="flex items-start gap-2">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            Tutup shift diblokir: ada {summary.pendingRequests} pengajuan koreksi transaksi/stok
            yang masih menunggu keputusan Teddy. Selesaikan persetujuan terlebih dahulu.
          </p>
        </div>
      ) : null}

      {error ? <Alert tone="error">{error}</Alert> : null}

      <Button
        type="button"
        size="lg"
        className="w-full"
        onClick={() => setConfirmOpen(true)}
        disabled={blocked}
      >
        <CheckCircle2 className="h-5 w-5" />
        Selesaikan &amp; Tutup Shift
      </Button>

      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Tutup shift sekarang?"
        description="Data kas, voucher, dan stok opname akan dikunci permanen."
      >
        <div className="space-y-3 text-sm">
          <div className="rounded-xl bg-stone-50 p-3">
            <div className="flex justify-between">
              <span className="text-stone-500">Total fisik laci</span>
              <b>{formatRupiah(totalActual)}</b>
            </div>
            <div className="flex justify-between">
              <span className="text-stone-500">Selisih kas</span>
              <b>{formatSignedRupiah(variance)}</b>
            </div>
            <div className="flex justify-between">
              <span className="text-stone-500">Item stok selisih</span>
              <b>{varianceCount}</b>
            </div>
          </div>
          {error ? <Alert tone="error">{error}</Alert> : null}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={() => setConfirmOpen(false)}>
              Batal
            </Button>
            <Button
              type="button"
              onClick={() => {
                if (varianceRows.length > 0) {
                  setError("");
                  setConfirmOpen(false);
                  setVarianceOpen(true);
                } else {
                  submit();
                }
              }}
              disabled={pending}
            >
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              {pending
                ? "Menutup shift…"
                : varianceRows.length > 0
                  ? "Isi Keterangan Selisih"
                  : "Selesaikan & Tutup Shift"}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={varianceOpen}
        onClose={() => setVarianceOpen(false)}
        title="Keterangan Selisih Stok Opname"
        description="Wajib diisi sebelum tutup shift dikonfirmasi."
        size="lg"
      >
        <div className="space-y-3">
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Terdapat <b>{varianceRows.length}</b> produk dengan selisih stok (Fisik &ne; Sistem).
            Isi keterangan / alasan selisih untuk masing-masing produk.
          </div>

          {varianceRows.map((row) => (
            <div key={row.productId} className="space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                <span className="min-w-0 truncate font-medium text-stone-800">
                  {row.productName}
                </span>
                <span
                  className={`shrink-0 font-semibold tabular-nums ${
                    row.variance > 0 ? "text-amber-700" : "text-rose-700"
                  }`}
                >
                  Sistem {row.systemStock} &rarr; Fisik {row.phys} (
                  {row.variance > 0 ? `+${row.variance}` : row.variance})
                </span>
              </div>
              <Input
                id={`variance-note-${row.productId}`}
                value={varianceNotes[row.productId] ?? ""}
                onChange={(e) =>
                  setVarianceNotes((prev) => ({ ...prev, [row.productId]: e.target.value }))
                }
                placeholder="Keterangan / alasan selisih (wajib)"
              />
            </div>
          ))}

          {error ? <Alert tone="error">{error}</Alert> : null}

          <Button type="button" className="w-full" onClick={submit} disabled={pending}>
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
            {pending ? "Menutup shift…" : "Selesaikan & Tutup Shift"}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
