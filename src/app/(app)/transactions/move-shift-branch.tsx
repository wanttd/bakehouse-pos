"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeftRight, TriangleAlert } from "lucide-react";
import { moveActiveShiftBranchAction } from "@/app/actions/branch";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Alert } from "@/components/ui/card";
import { Label } from "@/components/ui/input";

export function MoveShiftBranchButton({
  shiftId,
  shiftCode,
  cashierName,
  currentBranchId,
  currentBranchName,
  branches,
  busyBranchIds,
}: {
  shiftId: string;
  shiftCode: string;
  cashierName: string;
  currentBranchId: string;
  currentBranchName: string;
  branches: { id: string; name: string }[];
  busyBranchIds: string[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState("");
  const [state, setState] = useState<{ ok?: boolean; error?: string; message?: string }>({});
  const [pending, startTransition] = useTransition();

  function submit() {
    startTransition(async () => {
      const res = await moveActiveShiftBranchAction({ shiftId, targetBranchId: target });
      setState(res);
      if (res.ok) {
        setOpen(false);
        router.refresh();
      }
    });
  }

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => {
          setOpen(true);
          setTarget("");
          setState({});
        }}
      >
        <ArrowLeftRight className="h-4 w-4 shrink-0" />
        Pindahkan Cabang
      </Button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Pindahkan Cabang Shift Aktif?"
        description={`${shiftCode} \u00b7 ${cashierName}`}
      >
        <div className="space-y-3">
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-amber-800">
            <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0" />
            <div className="min-w-0 text-xs leading-relaxed">
              <p className="text-sm font-semibold">Koreksi salah buka cabang</p>
              <p className="mt-1">
                Seluruh data shift aktif di <b>{currentBranchName}</b> berpindah ke cabang
                tujuan: transaksi, riwayat transfer masuk &amp; pemakaian, pengajuan koreksi,
                serta stok fisik yang dipegang shift ini.
              </p>
              <p className="mt-1">Cabang tujuan tidak boleh memiliki shift aktif.</p>
            </div>
          </div>

          <div>
            <Label htmlFor="move-target">Cabang Tujuan</Label>
            <select
              id="move-target"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              className="h-11 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm"
            >
              <option value="">Pilih cabang tujuan...</option>
              {branches
                .filter((b) => b.id !== currentBranchId)
                .map((b) => (
                  <option key={b.id} value={b.id} disabled={busyBranchIds.includes(b.id)}>
                    {b.name}
                    {busyBranchIds.includes(b.id) ? " (shift aktif)" : ""}
                  </option>
                ))}
            </select>
          </div>

          {state.error ? <Alert tone="error">{state.error}</Alert> : null}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Batal
            </Button>
            <Button type="button" onClick={submit} disabled={!target || pending}>
              <ArrowLeftRight className="h-4 w-4" />
              {pending ? "Memindahkan..." : "Pindahkan Sekarang"}
            </Button>
          </div>
        </div>
      </Modal>

      {state.ok && !open ? (
        <p className="w-full text-[11px] font-medium text-emerald-700">{state.message}</p>
      ) : null}
    </>
  );
}
