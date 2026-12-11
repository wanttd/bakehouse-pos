import { redirect } from "next/navigation";
import { requireActiveShift } from "@/lib/access";
import { getShiftSummary } from "@/lib/shift-summary";
import { CloseShiftClient } from "./close-client";

export default async function CloseShiftPage() {
  const { shift } = await requireActiveShift();
  if (!shift) redirect("/select-branch");

  const summary = await getShiftSummary(shift.id);
  if (!summary) redirect("/select-branch");

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-bold text-stone-900">Tutup Shift</h1>
        <p className="text-xs text-stone-500">
          {shift.branch.name} &middot; Konfirmasi kas, voucher, dan sisa stok
        </p>
      </div>
      <CloseShiftClient summary={summary} />
    </div>
  );
}
