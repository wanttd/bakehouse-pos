"use client";

import { useEffect, useState } from "react";
import { FileImage, Loader2 } from "lucide-react";
import type { ShiftSummary } from "@/lib/shift-summary";
import { getShiftSummaryAction } from "@/app/actions/shift";
import { ReportPartsModal } from "@/components/report/report-parts-modal";
import { Button } from "@/components/ui/button";

export function LastShiftReport({
  latestShiftId,
  autoOpenShiftId,
  brand,
}: {
  latestShiftId: string | null;
  autoOpenShiftId: string | null;
  brand: { name: string; logoUrl: string | null };
}) {
  const [summary, setSummary] = useState<ShiftSummary | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function show(shiftId: string) {
    setLoading(true);
    setError("");
    const data = await getShiftSummaryAction(shiftId);
    setLoading(false);
    if (data) {
      setSummary(data);
      setOpen(true);
    } else {
      setError("Laporan tidak ditemukan.");
    }
  }

  useEffect(() => {
    if (autoOpenShiftId) void show(autoOpenShiftId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpenShiftId]);

  if (!latestShiftId && !autoOpenShiftId) return null;

  return (
    <>
      {latestShiftId ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => show(latestShiftId)}
          disabled={loading}
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <FileImage className="h-4 w-4 shrink-0" />
          )}
          Lihat Laporan Tutup Shift Terakhir (.JPEG)
        </Button>
      ) : null}
      {error ? <p className="mt-1 text-xs text-rose-700">{error}</p> : null}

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
    </>
  );
}
