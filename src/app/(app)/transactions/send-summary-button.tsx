"use client";

import { useState } from "react";
import { Loader2, Send } from "lucide-react";
import type { ShiftSummary } from "@/lib/shift-summary";
import { getShiftSummaryAction } from "@/app/actions/shift";
import { ReportPartsModal } from "@/components/report/report-parts-modal";
import { Button } from "@/components/ui/button";

export function SendSummaryButton({
  shiftId,
  label,
  brand,
}: {
  shiftId: string;
  label: string;
  brand: { name: string; logoUrl: string | null };
}) {
  const [summary, setSummary] = useState<ShiftSummary | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function start() {
    setLoading(true);
    setError("");
    const data = await getShiftSummaryAction(shiftId);
    setLoading(false);
    if (!data) {
      setError("Data shift tidak ditemukan.");
      return;
    }
    setSummary(data);
    setOpen(true);
  }

  return (
    <>
      <Button type="button" size="sm" onClick={start} disabled={loading} className="w-full sm:w-auto">
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        {loading ? "Menyiapkan..." : label}
      </Button>
      {error ? <p className="mt-1 text-xs text-rose-700">{error}</p> : null}

      {summary ? (
        <ReportPartsModal
          open={open}
          onClose={() => setOpen(false)}
          summary={summary}
          mode="INTERIM"
          brand={brand}
          filenamePrefix="Ringkasan-Shift"
        />
      ) : null}
    </>
  );
}
