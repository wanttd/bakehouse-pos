"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Send, Trash2 } from "lucide-react";
import {
  requestStockCorrectionAction,
  type StockApprovalState,
} from "@/app/actions/stock-correction";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";

export function CorrectionActions({
  kind,
  targetId,
  productName,
  currentQty,
}: {
  kind: "TRANSFER" | "USAGE";
  targetId: string;
  productName: string;
  currentQty: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [action, setAction] = useState<"EDIT" | "DELETE">("EDIT");
  const [qty, setQty] = useState(String(currentQty));
  const [reason, setReason] = useState("");
  const [state, setState] = useState<StockApprovalState>({});
  const [pending, startTransition] = useTransition();

  function openWith(nextAction: "EDIT" | "DELETE") {
    setAction(nextAction);
    setQty(String(currentQty));
    setReason("");
    setState({});
    setOpen(true);
  }

  function submit() {
    startTransition(async () => {
      const res = await requestStockCorrectionAction({
        kind,
        targetId,
        action,
        proposedQty: Number(qty) || 0,
        reason,
      });
      setState(res);
      if (res.ok) {
        setOpen(false);
        router.refresh();
      }
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-1">
      <button
        type="button"
        onClick={() => openWith("EDIT")}
        className="inline-flex h-8 items-center gap-1 rounded-lg border border-stone-200 px-2 text-[11px] font-medium text-stone-600 hover:bg-stone-50"
      >
        <Pencil className="h-3 w-3 shrink-0" />
        Ajukan Edit
      </button>
      <button
        type="button"
        onClick={() => openWith("DELETE")}
        className="inline-flex h-8 items-center gap-1 rounded-lg border border-rose-200 px-2 text-[11px] font-medium text-rose-700 hover:bg-rose-50"
      >
        <Trash2 className="h-3 w-3 shrink-0" />
        Ajukan Hapus
      </button>
      {state.ok && !open ? (
        <span className="text-[10px] text-emerald-700">{state.message}</span>
      ) : null}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={action === "EDIT" ? "Ajukan Edit Riwayat Stok" : "Ajukan Hapus Riwayat Stok"}
        description={productName}
      >
        <div className="space-y-3">
          {action === "EDIT" ? (
            <div>
              <Label>Kuantitas Baru</Label>
              <Input
                inputMode="numeric"
                value={qty}
                onChange={(e) => setQty(e.target.value.replace(/\D/g, ""))}
              />
              <p className="mt-1 text-xs text-stone-500">Kuantitas saat ini: {currentQty}</p>
            </div>
          ) : (
            <Alert tone="warning">
              Usulan menghapus riwayat ini ({currentQty} pcs). Stok baru berubah setelah
              disetujui Teddy.
            </Alert>
          )}
          <div>
            <Label>Alasan Pengajuan (wajib)</Label>
            <Textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={2}
              placeholder="Contoh: salah input kuantitas barang datang"
            />
          </div>
          {state.error ? <Alert tone="error">{state.error}</Alert> : null}
          <Button type="button" className="w-full" onClick={submit} disabled={pending}>
            <Send className="h-4 w-4" />
            {pending ? "Mengirim..." : "Kirim Pengajuan"}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
