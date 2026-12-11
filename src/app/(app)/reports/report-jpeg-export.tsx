"use client";

import { useState } from "react";
import { FileImage } from "lucide-react";
import type { ShiftSummary } from "@/lib/shift-summary";
import { ReportPartsModal } from "@/components/report/report-parts-modal";
import { Button } from "@/components/ui/button";

export function ReportJpegExport({
  summary,
  brand,
  from,
  to,
}: {
  summary: ShiftSummary;
  brand: { name: string; logoUrl: string | null };
  from: string;
  to: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
        <FileImage className="h-4 w-4 shrink-0" />
        Cetak / Unduh Laporan (.JPEG)
      </Button>
      <ReportPartsModal
        open={open}
        onClose={() => setOpen(false)}
        summary={summary}
        mode="CONSOLIDATED"
        brand={brand}
        filenamePrefix={`Rekap-${from}-sd-${to}`}
      />
    </>
  );
}
