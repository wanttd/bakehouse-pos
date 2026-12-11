"use client";

import { useState } from "react";
import { Loader2, MessageCircle, ReceiptText, Store } from "lucide-react";
import { getCustomerDetailAction, type CustomerDetail } from "@/app/actions/customer";
import { Modal } from "@/components/ui/modal";
import { formatDateTime, formatDate } from "@/lib/format";
import { formatRupiah } from "@/lib/safe-number";
import { displayWhatsapp } from "@/lib/whatsapp";

type CustomerRow = {
  id: string;
  whatsapp: string;
  lastBranchName: string | null;
  totalTransactions: number;
  totalSpend: number;
  lastProductName: string | null;
  lastReceiptSentAt: string | null;
};

export function CustomerList({
  customers,
}: {
  customers: CustomerRow[];
  summarySpend: number;
}) {
  const [detail, setDetail] = useState<CustomerDetail | null>(null);
  const [open, setOpen] = useState(false);
  const [loadingId, setLoadingId] = useState<string | null>(null);

  async function openDetail(id: string) {
    setLoadingId(id);
    const data = await getCustomerDetailAction(id);
    setLoadingId(null);
    if (data) {
      setDetail(data);
      setOpen(true);
    }
  }

  return (
    <>
      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
        {/* Desktop table */}
        <table className="hidden w-full text-sm md:table">
          <thead>
            <tr className="border-b border-stone-200 bg-stone-50 text-left text-xs text-stone-500">
              <th className="px-4 py-2.5 font-medium">No. WhatsApp</th>
              <th className="px-3 py-2.5 font-medium">Cabang Terakhir</th>
              <th className="px-3 py-2.5 text-right font-medium">Transaksi</th>
              <th className="px-3 py-2.5 text-right font-medium">Total Belanja</th>
              <th className="px-3 py-2.5 font-medium">Terakhir Kirim</th>
              <th className="px-4 py-2.5" />
            </tr>
          </thead>
          <tbody>
            {customers.map((c) => (
              <tr key={c.id} className="border-b border-stone-100 last:border-0">
                <td className="px-4 py-2.5 font-medium text-stone-900">
                  {displayWhatsapp(c.whatsapp)}
                </td>
                <td className="max-w-[180px] truncate px-3 py-2.5 text-stone-600">
                  {c.lastBranchName ?? "-"}
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums">{c.totalTransactions}x</td>
                <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                  {formatRupiah(c.totalSpend)}
                </td>
                <td className="px-3 py-2.5 text-xs text-stone-500">
                  {c.lastReceiptSentAt ? formatDateTime(c.lastReceiptSentAt) : "-"}
                </td>
                <td className="px-4 py-2.5">
                  <div className="flex justify-end gap-1">
                    <a
                      href={`https://wa.me/${c.whatsapp}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-200 px-2 text-xs font-medium text-emerald-700 hover:bg-emerald-50"
                    >
                      <MessageCircle className="h-4 w-4 shrink-0" />
                      Chat WA
                    </a>
                    <button
                      type="button"
                      onClick={() => openDetail(c.id)}
                      disabled={loadingId === c.id}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-stone-200 px-2 text-xs font-medium text-stone-600 hover:bg-stone-50"
                    >
                      {loadingId === c.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <ReceiptText className="h-4 w-4 shrink-0" />
                      )}
                      Riwayat
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Mobile cards */}
        <div className="divide-y divide-stone-100 md:hidden">
          {customers.map((c) => (
            <div key={c.id} className="p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-stone-900">
                    {displayWhatsapp(c.whatsapp)}
                  </p>
                  <p className="flex items-center gap-1 truncate text-xs text-stone-500">
                    <Store className="h-3.5 w-3.5 shrink-0" />
                    {c.lastBranchName ?? "-"}
                  </p>
                </div>
                <p className="shrink-0 text-sm font-bold text-stone-900">
                  {formatRupiah(c.totalSpend)}
                </p>
              </div>
              <p className="mt-0.5 text-xs text-stone-500">
                {c.totalTransactions}x transaksi &middot;{" "}
                {c.lastReceiptSentAt ? formatDate(c.lastReceiptSentAt) : "-"}
              </p>
              <div className="mt-2 flex gap-1.5">
                <a
                  href={`https://wa.me/${c.whatsapp}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-emerald-200 text-xs font-medium text-emerald-700"
                >
                  <MessageCircle className="h-4 w-4 shrink-0" />
                  Chat WA
                </a>
                <button
                  type="button"
                  onClick={() => openDetail(c.id)}
                  disabled={loadingId === c.id}
                  className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-stone-200 text-xs font-medium text-stone-600"
                >
                  {loadingId === c.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ReceiptText className="h-4 w-4 shrink-0" />
                  )}
                  Riwayat Struk
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={detail ? `Riwayat - ${displayWhatsapp(detail.customer.whatsapp)}` : "Riwayat"}
        description={
          detail
            ? `${detail.customer.totalTransactions}x transaksi \u00b7 ${formatRupiah(detail.customer.totalSpend)} total belanja`
            : undefined
        }
        size="lg"
      >
        {detail ? (
          <div className="space-y-2">
            {detail.logs.length === 0 ? (
              <p className="py-6 text-center text-sm text-stone-400">
                Belum ada struk yang dikirim ke nomor ini.
              </p>
            ) : (
              detail.logs.map((log) => (
                <div key={log.id} className="rounded-xl border border-stone-100 p-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-stone-900">
                        {log.invoiceNo ?? "Struk"}
                      </p>
                      <p className="truncate text-xs text-stone-500">
                        {log.branchName} &middot; {formatDateTime(log.sentAt)}
                      </p>
                    </div>
                    <p className="shrink-0 text-sm font-bold">{formatRupiah(log.total)}</p>
                  </div>
                  {log.items.length > 0 ? (
                    <p className="mt-1 line-clamp-2 text-xs text-stone-500">
                      {log.items.map((i) => `${i.productName} x${i.qty}`).join(", ")}
                    </p>
                  ) : null}
                </div>
              ))
            )}
          </div>
        ) : null}
      </Modal>
    </>
  );
}
