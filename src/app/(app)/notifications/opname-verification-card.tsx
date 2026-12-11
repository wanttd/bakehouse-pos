"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ClipboardCheck, Loader2 } from "lucide-react";
import { verifyOpnameAction } from "@/app/actions/shift";
import { Button } from "@/components/ui/button";
import { Alert, Badge } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { formatDateTime } from "@/lib/format";

type VarianceRow = {
  productName: string;
  systemStock: number;
  physicalStock: number;
  variance: number;
  note: string | null;
};

export function OpnameVerificationCard({
  shiftId,
  shiftCode,
  branchName,
  cashierName,
  closedAt,
  rows,
}: {
  shiftId: string;
  shiftCode: string;
  branchName: string;
  cashierName: string;
  closedAt: string | null;
  rows: VarianceRow[];
}) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function verify() {
    setMessage("");
    setError("");
    startTransition(async () => {
      const res = await verifyOpnameAction({ shiftId, note });
      if (res.ok) {
        setMessage(res.message ?? "Terverifikasi.");
        router.refresh();
      } else {
        setError(res.error ?? "Gagal memverifikasi.");
      }
    });
  }

  const totalVariance = rows.reduce((a, r) => a + r.variance, 0);

  return (
    <div className="rounded-2xl border border-amber-200 bg-white p-3.5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-mono text-[11px] font-semibold text-brand-700">{shiftCode}</p>
          <p className="truncate text-sm font-semibold text-stone-900">
            Selisih Opname &middot; {branchName}
          </p>
          <p className="truncate text-xs text-stone-500">
            Kasir {cashierName} &middot; Tutup shift {closedAt ? formatDateTime(closedAt) : "-"}
          </p>
        </div>
        <Badge className="border-amber-200 bg-amber-50 text-amber-800">
          Menunggu Verifikasi Teddy
        </Badge>
      </div>

      <div className="mt-2 overflow-x-auto rounded-xl border border-stone-100">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-stone-50 text-left text-stone-500">
              <th className="px-2 py-1.5 font-medium">Produk</th>
              <th className="px-2 py-1.5 text-right font-medium">Sistem</th>
              <th className="px-2 py-1.5 text-right font-medium">Fisik</th>
              <th className="px-2 py-1.5 text-right font-medium">Selisih</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, index) => (
              <tr key={index} className="border-t border-stone-100">
                <td className="max-w-[200px] truncate px-2 py-1.5">{r.productName}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">{r.systemStock}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">{r.physicalStock}</td>
                <td
                  className={`px-2 py-1.5 text-right font-semibold tabular-nums ${
                    r.variance < 0 ? "text-rose-700" : "text-amber-700"
                  }`}
                >
                  {r.variance > 0 ? `+${r.variance}` : r.variance}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-stone-200 font-bold">
              <td className="px-2 py-1.5" colSpan={3}>
                Total selisih
              </td>
              <td className="px-2 py-1.5 text-right tabular-nums">
                {totalVariance > 0 ? `+${totalVariance}` : totalVariance}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      <div className="mt-2">
        <Label htmlFor={`opname-note-${shiftId}`} className="text-xs">
          Catatan Verifikasi Admin (opsional)
        </Label>
        <Input
          id={`opname-note-${shiftId}`}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Contoh: sudah dicek bersama kasir"
          className="h-10"
        />
      </div>

      {message ? <Alert tone="success" className="mt-2">{message}</Alert> : null}
      {error ? <Alert tone="error" className="mt-2">{error}</Alert> : null}

      <Button
        type="button"
        size="sm"
        variant="success"
        className="mt-2 w-full sm:w-auto"
        onClick={verify}
        disabled={pending}
      >
        {pending ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <ClipboardCheck className="h-4 w-4" />
        )}
        {pending ? "Memverifikasi..." : "Verifikasi Selisih Opname"}
      </Button>
      <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-stone-400">
        <CheckCircle2 className="h-3 w-3" />
        Setelah diverifikasi status laporan berubah menjadi Terverifikasi oleh Teddy.
      </p>
    </div>
  );
}
