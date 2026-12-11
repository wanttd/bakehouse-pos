"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Pencil, Trash2, XCircle } from "lucide-react";
import {
  adminChangeStockHistoryAction,
  decideStockCorrectionAction,
} from "@/app/actions/stock-correction";
import { Button } from "@/components/ui/button";
import { Alert, Badge, Card } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { StockInvoiceButton, type StockInvoiceData } from "@/components/stock/stock-invoice-view";
import { formatDateTime } from "@/lib/format";
import { USAGE_LABEL } from "@/lib/constants";

export type PendingRow = {
  id: string;
  kind: string;
  action: string;
  productName: string;
  originalQty: number;
  proposedQty: number | null;
  reason: string;
  branchName: string;
  requesterName: string;
  createdAt: string;
  invoice?: StockInvoiceData | null;
};

export type RequestHistoryRow = PendingRow & {
  status: string;
  decisionNote: string | null;
  decidedAt: string | null;
  creatorName: string | null;
};

export type StockHistoryGroup = {
  groupId: string;
  kind: "TRANSFER" | "USAGE";
  invoiceNo: string;
  createdAt: string;
  branchName: string;
  officerName: string;
  reference?: string | null;
  category?: string | null;
  note?: string | null;
  totalQty: number;
  items: { id: string; productName: string; qty: number }[];
  invoice: StockInvoiceData;
};

type DirectTarget = {
  kind: "TRANSFER" | "USAGE";
  id: string;
  productName: string;
  qty: number;
};

function kindLabel(kind: string) {
  return kind === "TRANSFER" ? "Transfer Masuk" : "Pemakaian";
}

export function StockApprovalsClient({
  pending,
  requestHistory,
  transferHistory,
  usageHistory,
  brand,
}: {
  pending: PendingRow[];
  requestHistory: RequestHistoryRow[];
  transferHistory: StockHistoryGroup[];
  usageHistory: StockHistoryGroup[];
  brand: { name: string; logoUrl: string | null };
}) {
  const router = useRouter();
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, startTransition] = useTransition();

  const [direct, setDirect] = useState<DirectTarget | null>(null);
  const [directAction, setDirectAction] = useState<"EDIT" | "DELETE">("EDIT");
  const [directQty, setDirectQty] = useState("0");
  const [directError, setDirectError] = useState("");

  function decide(requestId: string, decision: "APPROVE" | "REJECT") {
    startTransition(async () => {
      const res = await decideStockCorrectionAction({
        requestId,
        decision,
        note: notes[requestId] ?? "",
      });
      setMessage({
        tone: res.ok ? "success" : "error",
        text: res.ok ? res.message ?? "Berhasil." : res.error ?? "Gagal.",
      });
      if (res.ok) router.refresh();
    });
  }

  function openDirect(target: DirectTarget, action: "EDIT" | "DELETE") {
    setDirect(target);
    setDirectAction(action);
    setDirectQty(String(target.qty));
    setDirectError("");
  }

  function submitDirect() {
    if (!direct) return;
    setDirectError("");
    startTransition(async () => {
      const res = await adminChangeStockHistoryAction({
        kind: direct.kind,
        targetId: direct.id,
        action: directAction,
        qty: Number(directQty) || 0,
      });
      if (res.ok) {
        setDirect(null);
        setMessage({ tone: "success", text: res.message ?? "Berhasil." });
        router.refresh();
      } else {
        setDirectError(res.error ?? "Gagal.");
      }
    });
  }

  return (
    <div className="space-y-4">
      {message ? <Alert tone={message.tone}>{message.text}</Alert> : null}

      <section>
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-sm font-semibold text-stone-900">Menunggu Persetujuan</p>
          <Badge className="border-amber-200 bg-amber-50 text-amber-800">{pending.length} pending</Badge>
        </div>
        {pending.length === 0 ? (
          <Card className="p-4 text-center text-sm text-stone-400">
            Tidak ada pengajuan koreksi stok.
          </Card>
        ) : (
          <div className="space-y-2">
            {pending.map((r) => (
              <Card key={r.id} className="p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-stone-900">
                      <Badge className="border-stone-200 bg-stone-50 text-stone-600">
                        {kindLabel(r.kind)}
                      </Badge>
                      <Badge
                        className={
                          r.action === "DELETE"
                            ? "border-rose-200 bg-rose-50 text-rose-700"
                            : "border-sky-200 bg-sky-50 text-sky-700"
                        }
                      >
                        {r.action === "DELETE" ? "Ajukan Hapus" : "Ajukan Edit"}
                      </Badge>
                      <span className="truncate">{r.productName}</span>
                    </p>
                    <p className="mt-0.5 text-xs text-stone-500">
                      {r.branchName} &middot; {r.requesterName} &middot; {formatDateTime(r.createdAt)}
                    </p>
                    <p className="mt-1 text-xs text-stone-600">
                      Kuantitas: <b>{r.originalQty}</b> &rarr;{" "}
                      <b>{r.proposedQty === null ? "hapus" : r.proposedQty}</b>
                    </p>
                    <p className="mt-0.5 text-xs text-stone-500">Alasan: {r.reason}</p>
                    {r.invoice ? (
                      <div className="mt-1">
                        <StockInvoiceButton invoice={r.invoice} brand={brand} />
                      </div>
                    ) : null}
                  </div>
                </div>
                <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                  <Input
                    value={notes[r.id] ?? ""}
                    onChange={(e) => setNotes((n) => ({ ...n, [r.id]: e.target.value }))}
                    placeholder="Catatan keputusan (opsional)"
                    className="h-10 flex-1"
                  />
                  <div className="flex gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="success"
                      onClick={() => decide(r.id, "APPROVE")}
                      disabled={busy}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Setujui
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="danger"
                      onClick={() => decide(r.id, "REJECT")}
                      disabled={busy}
                    >
                      <XCircle className="h-4 w-4" />
                      Tolak
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      <div className="grid gap-3 lg:grid-cols-2">
        <Card className="overflow-hidden">
          <div className="border-b border-stone-100 px-4 py-3">
            <p className="text-sm font-semibold text-stone-900">Riwayat Transfer Masuk</p>
            <p className="text-xs text-stone-500">Koreksi langsung oleh Teddy</p>
          </div>
          <ul className="max-h-[420px] divide-y divide-stone-100 overflow-y-auto">
            {transferHistory.length === 0 ? (
              <li className="px-4 py-6 text-center text-sm text-stone-400">Belum ada data.</li>
            ) : (
              transferHistory.map((group) => (
                <HistoryGroup
                  key={group.groupId}
                  group={group}
                  brand={brand}
                  onDirect={openDirect}
                />
              ))
            )}
          </ul>
        </Card>

        <Card className="overflow-hidden">
          <div className="border-b border-stone-100 px-4 py-3">
            <p className="text-sm font-semibold text-stone-900">Riwayat Pemakaian Barang</p>
            <p className="text-xs text-stone-500">Koreksi langsung oleh Teddy</p>
          </div>
          <ul className="max-h-[420px] divide-y divide-stone-100 overflow-y-auto">
            {usageHistory.length === 0 ? (
              <li className="px-4 py-6 text-center text-sm text-stone-400">Belum ada data.</li>
            ) : (
              usageHistory.map((group) => (
                <HistoryGroup
                  key={group.groupId}
                  group={group}
                  brand={brand}
                  onDirect={openDirect}
                />
              ))
            )}
          </ul>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="border-b border-stone-100 px-4 py-3">
          <p className="text-sm font-semibold text-stone-900">Riwayat Keputusan Pengajuan</p>
        </div>
        <ul className="divide-y divide-stone-100">
          {requestHistory.length === 0 ? (
            <li className="px-4 py-6 text-center text-sm text-stone-400">Belum ada riwayat.</li>
          ) : (
            requestHistory.map((r) => (
              <li key={r.id} className="px-4 py-2.5 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-stone-900">
                      {r.productName}{" "}
                      <span className="text-xs text-stone-400">
                        ({kindLabel(r.kind)} &middot; {r.action})
                      </span>
                    </p>
                    <p className="truncate text-xs text-stone-500">
                      {r.branchName} &middot; {r.requesterName} &middot;{" "}
                      {r.decidedAt ? formatDateTime(r.decidedAt) : "-"}
                    </p>
                  </div>
                  <Badge
                    className={
                      r.status === "APPROVED"
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : "border-rose-200 bg-rose-50 text-rose-700"
                    }
                  >
                    {r.status === "APPROVED" ? "Disetujui" : "Ditolak"}
                  </Badge>
                </div>
              </li>
            ))
          )}
        </ul>
      </Card>

      <Modal
        open={Boolean(direct)}
        onClose={() => setDirect(null)}
        title={directAction === "EDIT" ? "Edit Langsung Riwayat Stok" : "Hapus Langsung Riwayat Stok"}
        description={direct?.productName}
      >
        <div className="space-y-3">
          {directAction === "EDIT" ? (
            <div>
              <Label>Kuantitas Baru</Label>
              <Input
                inputMode="numeric"
                value={directQty}
                onChange={(e) => setDirectQty(e.target.value.replace(/\D/g, ""))}
              />
            </div>
          ) : (
            <Alert tone="warning">
              Menghapus riwayat ini ({direct?.qty} pcs) akan menyesuaikan stok cabang. Stok akhir
              tidak boleh minus.
            </Alert>
          )}
          {directError ? <Alert tone="error">{directError}</Alert> : null}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={() => setDirect(null)}>
              Batal
            </Button>
            <Button
              type="button"
              variant={directAction === "DELETE" ? "danger" : "primary"}
              onClick={submitDirect}
              disabled={busy}
            >
              {busy ? "Memproses..." : "Terapkan Langsung"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function HistoryGroup({
  group,
  brand,
  onDirect,
}: {
  group: StockHistoryGroup;
  brand: { name: string; logoUrl: string | null };
  onDirect: (target: DirectTarget, action: "EDIT" | "DELETE") => void;
}) {
  return (
    <li className="px-4 py-2.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-mono text-[11px] font-semibold text-brand-700">
            {group.invoiceNo}
          </p>
          <p className="truncate text-xs text-stone-500">
            {group.branchName} &middot; {group.officerName} &middot;{" "}
            {formatDateTime(group.createdAt)}
          </p>
          <p className="text-[11px] text-stone-400">
            {group.items.length} item &middot; {group.totalQty} pcs
            {group.reference ? ` \u00b7 ${group.reference}` : ""}
            {group.category ? ` \u00b7 ${USAGE_LABEL[group.category] ?? group.category}` : ""}
          </p>
          {group.note ? (
            <p className="truncate text-[11px] text-stone-400">{group.note}</p>
          ) : null}
        </div>
        <StockInvoiceButton invoice={group.invoice} brand={brand} />
      </div>

      <ul className="mt-1 divide-y divide-stone-50">
        {group.items.map((item) => (
          <li key={item.id} className="flex items-center justify-between gap-2 py-1 text-xs">
            <span className="min-w-0 truncate">
              {item.productName} <b>x{item.qty}</b>
            </span>
            <span className="flex shrink-0 gap-1">
              <button
                type="button"
                onClick={() =>
                  onDirect(
                    { kind: group.kind, id: item.id, productName: item.productName, qty: item.qty },
                    "EDIT"
                  )
                }
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-50"
                aria-label="Edit langsung"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  onDirect(
                    { kind: group.kind, id: item.id, productName: item.productName, qty: item.qty },
                    "DELETE"
                  )
                }
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50"
                aria-label="Hapus langsung"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </span>
          </li>
        ))}
      </ul>
    </li>
  );
}
