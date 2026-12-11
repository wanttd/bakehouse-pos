"use client";

import { useState } from "react";
import { FileImage, Loader2 } from "lucide-react";
import type { ShiftSummary } from "@/lib/shift-summary";
import { getShiftSummaryAction } from "@/app/actions/shift";
import { ReportPartsModal } from "@/components/report/report-parts-modal";
import { Card } from "@/components/ui/card";
import { formatDateTime } from "@/lib/format";
import { formatRupiah } from "@/lib/safe-number";

type Row = {
  id: string;
  closedAt: string;
  branchName: string;
  cashierName: string;
  shiftCode: string | null;
  net: number;
};

export function ShiftReportHistory({
  shifts,
  brand,
}: {
  shifts: Row[];
  brand: { name: string; logoUrl: string | null };
}) {
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [summary, setSummary] = useState<ShiftSummary | null>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");

  async function openShift(id: string) {
    setLoadingId(id);
    setError("");
    const data = await getShiftSummaryAction(id);
    setLoadingId(null);
    if (data) {
      setSummary(data);
      setOpen(true);
    } else {
      setError("Laporan shift tidak dapat diakses.");
    }
  }

  return (
    <Card className="overflow-hidden">
      <div className="border-b border-stone-100 px-4 py-3">
        <p className="text-sm font-semibold text-stone-900">Riwayat Laporan Tutup Shift</p>
        <p className="text-xs text-stone-500">
          Buka kembali laporan `.jpeg` 3 bagian, kirim ke Telegram, atau unduh.
        </p>
        {error ? <p className="mt-1 text-xs text-rose-700">{error}</p> : null}
      </div>
      <ul className="max-h-[420px] divide-y divide-stone-100 overflow-y-auto">
        {shifts.length === 0 ? (
          <li className="px-4 py-6 text-center text-sm text-stone-400">
            Belum ada shift ditutup pada rentang ini.
          </li>
        ) : (
          shifts.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-stone-900">
                  {s.branchName} <span className="text-stone-400">&middot; {s.cashierName}</span>
                </p>
                <p className="truncate text-xs text-stone-500">
                  {formatDateTime(s.closedAt)} &middot; Omset {formatRupiah(s.net)}
                </p>
                {s.shiftCode ? (
                  <p className="truncate font-mono text-[10px] text-stone-400">{s.shiftCode}</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => openShift(s.id)}
                disabled={loadingId === s.id}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-stone-200 px-2.5 text-xs font-medium text-stone-600 hover:bg-stone-50"
              >
                {loadingId === s.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FileImage className="h-4 w-4 shrink-0" />
                )}
                Lihat Laporan
              </button>
            </li>
          ))
        )}
      </ul>

      {summary ? (
        <ReportPartsModal
          open={open}
          onClose={() => setOpen(false)}
          summary={summary}
          mode="FINAL"
          brand={brand}
          filenamePrefix="Laporan-Tutup-Shift"
        />
      ) : null}
    </Card>
  );
}
