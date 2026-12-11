"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Minus,
  Pencil,
  Plus,
  Printer,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { requestTransactionAction, decideTransactionAction } from "@/app/actions/transaction";
import { Button } from "@/components/ui/button";
import { Badge, Alert } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { ReceiptModal } from "@/components/receipt/receipt-modal";
import type { ReceiptConfigData, ReceiptData } from "@/components/receipt/receipt-view";
import { formatDateTime } from "@/lib/format";
import { formatRupiah } from "@/lib/safe-number";
import { TX_STATUS_LABEL, TX_STATUS_STYLE } from "@/lib/constants";
import { cn } from "@/lib/cn";

export type TxListItem = {
  id: string;
  invoiceNo: string;
  status: string;
  paymentMethod: string;
  subtotal: number;
  discountTotal: number;
  discountLabel: string | null;
  total: number;
  paidAmount: number;
  changeAmount: number;
  qrisRef: string | null;
  customerWhatsapp: string | null;
  createdAt: string;
  branch: { id: string; name: string; address: string | null; phone: string | null };
  cashierName: string;
  shiftCode: string | null;
  items: { productId: string; productName: string; qty: number; unitPrice: number; subtotal: number }[];
  requestType: string | null;
  requestReason: string | null;
  decisionNote: string | null;
  snapshot: string | null;
};

export function TransactionCard({
  tx,
  isAdmin,
  receiptConfig,
}: {
  tx: TxListItem;
  isAdmin: boolean;
  receiptConfig: ReceiptConfigData;
}) {
  const router = useRouter();
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [requestOpen, setRequestOpen] = useState(false);
  const [decisionOpen, setDecisionOpen] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [pending, startTransition] = useTransition();

  // edit proposal state
  const [editQty, setEditQty] = useState<Record<string, number>>(() =>
    Object.fromEntries(tx.items.map((i) => [i.productId, i.qty]))
  );
  const [editDiscount, setEditDiscount] = useState(String(tx.discountTotal));
  const [editPayment, setEditPayment] = useState(tx.paymentMethod === "QRIS" ? "QRIS" : "CASH");
  const [reason, setReason] = useState("");
  const [decisionNote, setDecisionNote] = useState("");

  const proposedItems = useMemo(
    () =>
      tx.items
        .map((i) => ({ ...i, newQty: editQty[i.productId] ?? 0 }))
        .filter((i) => i.newQty !== i.qty),
    [tx.items, editQty]
  );

  const isPendingRequest = tx.status === "EDIT_PENDING" || tx.status === "VOID_PENDING";

  const receiptData: ReceiptData = {
    invoiceNo: tx.invoiceNo,
    createdAt: tx.createdAt,
    branch: tx.branch,
    cashierName: tx.cashierName,
    customerWhatsapp: tx.customerWhatsapp,
    items: tx.items.map((i) => ({
      productName: i.productName,
      qty: i.qty,
      unitPrice: i.unitPrice,
      subtotal: i.subtotal,
    })),
    subtotal: tx.subtotal,
    discountTotal: tx.discountTotal,
    discountLabel: tx.discountLabel,
    total: tx.total,
    paymentMethod: tx.paymentMethod,
    paidAmount: tx.paidAmount,
    changeAmount: tx.changeAmount,
    qrisRef: tx.qrisRef,
  };

  function submitRequest(type: "EDIT" | "VOID") {
    setError("");
    startTransition(async () => {
      const res = await requestTransactionAction({
        transactionId: tx.id,
        type,
        reason,
        proposal:
          type === "EDIT"
            ? {
                items: Object.entries(editQty)
                  .filter(([, qty]) => qty > 0)
                  .map(([productId, qty]) => ({ productId, qty })),
                discountTotal: Number(editDiscount.replace(/\D/g, "")) || 0,
                paymentMethod: editPayment === "QRIS" ? "QRIS" : "CASH",
              }
            : undefined,
      });
      if (res.ok) {
        setInfo(res.message ?? "Pengajuan terkirim.");
        setRequestOpen(false);
        router.refresh();
      } else {
        setError(res.error ?? "Gagal mengirim pengajuan.");
      }
    });
  }

  function submitDecision(decision: "APPROVE" | "REJECT") {
    setError("");
    startTransition(async () => {
      const res = await decideTransactionAction({
        transactionId: tx.id,
        decision,
        note: decisionNote,
      });
      if (res.ok) {
        setInfo(res.message ?? "Keputusan tersimpan.");
        setDecisionOpen(false);
        router.refresh();
      } else {
        setError(res.error ?? "Gagal memproses keputusan.");
      }
    });
  }

  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-stone-900">{tx.invoiceNo}</p>
          <p className="truncate text-xs text-stone-500">
            {tx.branch.name} &middot; {tx.cashierName} &middot; {formatDateTime(tx.createdAt)}
          </p>
          {tx.shiftCode ? (
            <p className="truncate font-mono text-[10px] text-stone-400">{tx.shiftCode}</p>
          ) : null}
        </div>
        <Badge className={cn("border", TX_STATUS_STYLE[tx.status] ?? "border-stone-200 bg-stone-100 text-stone-600")}>
          {TX_STATUS_LABEL[tx.status] ?? tx.status}
        </Badge>
      </div>

      <div className="mt-2 space-y-0.5 text-xs text-stone-600">
        {tx.items.slice(0, 3).map((item) => (
          <p key={item.productId} className="truncate">
            {item.productName} <span className="text-stone-400">x{item.qty}</span>
          </p>
        ))}
        {tx.items.length > 3 ? (
          <p className="text-stone-400">+{tx.items.length - 3} produk lainnya</p>
        ) : null}
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-2">
        <div className="text-xs text-stone-500">
          <span className="rounded-md bg-stone-100 px-1.5 py-0.5 font-medium text-stone-600">
            {tx.paymentMethod}
          </span>
          {tx.customerWhatsapp ? <span className="ml-2">WA: {tx.customerWhatsapp}</span> : null}
        </div>
        <p className="text-base font-bold text-stone-900">{formatRupiah(tx.total)}</p>
      </div>

      {isPendingRequest ? (
        <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs text-amber-800">
          <p className="font-medium">
            {tx.requestType === "EDIT" ? "Pengajuan Pengubahan" : "Pengajuan Pembatalan"}
          </p>
          <p className="mt-0.5">Alasan: {tx.requestReason ?? "-"}</p>
        </div>
      ) : null}

      {info ? <Alert tone="success" className="mt-2">{info}</Alert> : null}

      <div className="mt-2.5 flex flex-wrap gap-1.5">
        <Button type="button" size="sm" variant="outline" onClick={() => setReceiptOpen(true)}>
          <Printer className="h-4 w-4 shrink-0" />
          Struk / Kirim WA
        </Button>

        {!isAdmin && tx.status === "COMPLETED" ? (
          <>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setReason("");
                setError("");
                setRequestOpen(true);
              }}
            >
              <Pencil className="h-4 w-4 shrink-0" />
              Ajukan Pengubahan
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="border-rose-200 text-rose-700 hover:bg-rose-50"
              onClick={() => {
                setReason("");
                setError("");
                setRequestOpen(true);
              }}
            >
              <XCircle className="h-4 w-4 shrink-0" />
              Ajukan Pembatalan
            </Button>
          </>
        ) : null}

        {isAdmin && isPendingRequest ? (
          <>
            <Button type="button" size="sm" variant="success" onClick={() => setDecisionOpen(true)}>
              <ShieldCheck className="h-4 w-4 shrink-0" />
              Tinjau Pengajuan
            </Button>
          </>
        ) : null}
      </div>

      <ReceiptModal
        open={receiptOpen}
        onClose={() => setReceiptOpen(false)}
        config={receiptConfig}
        data={receiptData}
        branchId={tx.branch.id}
        transactionId={tx.id}
      />

      <Modal
        open={requestOpen}
        onClose={() => setRequestOpen(false)}
        title="Ajukan Koreksi Transaksi"
        description={`${tx.invoiceNo} - butuh persetujuan Teddy`}
        size="lg"
      >
        <div className="space-y-3">
          <div>
            <Label>Usulan Item & Kuantitas (kosongkan qty untuk menghapus item)</Label>
            <div className="space-y-1.5">
              {tx.items.map((item) => {
                const qty = editQty[item.productId] ?? 0;
                return (
                  <div key={item.productId} className="flex items-center gap-2 rounded-xl border border-stone-100 p-2">
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-xs font-medium leading-snug">{item.productName}</p>
                      <p className="text-[10px] text-stone-400">
                        Asli: {item.qty} x {formatRupiah(item.unitPrice)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setEditQty((prev) => ({ ...prev, [item.productId]: Math.max(0, qty - 1) }))
                        }
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-stone-200"
                        aria-label="Kurangi"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-6 text-center text-sm font-semibold">{qty}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setEditQty((prev) => ({ ...prev, [item.productId]: qty + 1 }))
                        }
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-stone-200"
                        aria-label="Tambah"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            {proposedItems.length > 0 ? (
              <p className="mt-1 text-xs text-amber-700">
                {proposedItems.length} item berubah dari transaksi asli.
              </p>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label htmlFor={`disc-${tx.id}`}>Diskon Total (Rp)</Label>
              <Input
                id={`disc-${tx.id}`}
                inputMode="numeric"
                value={editDiscount}
                onChange={(e) => setEditDiscount(e.target.value.replace(/\D/g, ""))}
              />
            </div>
            <div>
              <Label htmlFor={`pay-${tx.id}`}>Metode Bayar</Label>
              <select
                id={`pay-${tx.id}`}
                value={editPayment}
                onChange={(e) => setEditPayment(e.target.value)}
                className="h-11 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm"
              >
                <option value="CASH">CASH</option>
                <option value="QRIS">QRIS</option>
              </select>
            </div>
          </div>

          <div>
            <Label htmlFor={`reason-${tx.id}`}>Alasan Pengajuan (wajib)</Label>
            <Textarea
              id={`reason-${tx.id}`}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Contoh: salah input metode bayar QRIS ke Cash"
              rows={2}
            />
          </div>

          {error ? <Alert tone="error">{error}</Alert> : null}

          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" onClick={() => submitRequest("VOID")} disabled={pending}>
              <XCircle className="h-4 w-4" />
              Ajukan Pembatalan
            </Button>
            <Button type="button" onClick={() => submitRequest("EDIT")} disabled={pending}>
              <Pencil className="h-4 w-4" />
              Ajukan Pengubahan
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={decisionOpen}
        onClose={() => setDecisionOpen(false)}
        title="Tinjau Pengajuan"
        description={tx.invoiceNo}
        size="lg"
      >
        <div className="space-y-3">
          <div className="rounded-xl bg-stone-50 p-3 text-sm">
            <p className="font-medium text-stone-900">
              {tx.requestType === "EDIT" ? "Pengajuan Pengubahan" : "Pengajuan Pembatalan"}
            </p>
            <p className="mt-1 text-xs text-stone-600">Alasan kasir: {tx.requestReason ?? "-"}</p>
            <p className="mt-1 text-xs text-stone-600">
              Total saat ini: <b>{formatRupiah(tx.total)}</b> ({tx.paymentMethod})
            </p>
            {tx.snapshot ? <ProposalPreview snapshot={tx.snapshot} /> : null}
          </div>
          <div>
            <Label htmlFor={`decision-note-${tx.id}`}>Catatan Keputusan (opsional)</Label>
            <Textarea
              id={`decision-note-${tx.id}`}
              value={decisionNote}
              onChange={(e) => setDecisionNote(e.target.value)}
              rows={2}
              placeholder="Contoh: sudah dicek dengan kasir"
            />
          </div>
          {error ? <Alert tone="error">{error}</Alert> : null}
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="danger" onClick={() => submitDecision("REJECT")} disabled={pending}>
              <XCircle className="h-4 w-4" />
              Tolak
            </Button>
            <Button type="button" variant="success" onClick={() => submitDecision("APPROVE")} disabled={pending}>
              <CheckCircle2 className="h-4 w-4" />
              Setujui
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function ProposalPreview({ snapshot }: { snapshot: string }) {
  try {
    const parsed = JSON.parse(snapshot) as {
      original?: { items?: { productName: string; qty: number }[]; total?: number };
      proposed?: { items?: { productId: string; qty: number; productName?: string }[]; discountTotal?: number; paymentMethod?: string };
    };
    if (!parsed.proposed) return null;
    const originalMap = new Map((parsed.original?.items ?? []).map((i) => [i.productName, i.qty]));
    return (
      <div className="mt-2 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-2 text-xs text-sky-900">
        <p className="font-medium">Usulan baru:</p>
        {(parsed.proposed.items ?? []).map((i) => (
          <p key={i.productId}>
            {i.productName ?? i.productId.slice(0, 8)}: qty {i.qty}
          </p>
        ))}
        <p>
          Diskon: {formatRupiah(parsed.proposed.discountTotal ?? 0)} &middot; Bayar:{" "}
          {parsed.proposed.paymentMethod}
        </p>
        <p className="text-sky-700/70">
          Asli: {originalMap.size} produk &middot; {formatRupiah(parsed.original?.total ?? 0)}
        </p>
      </div>
    );
  } catch {
    return null;
  }
}
