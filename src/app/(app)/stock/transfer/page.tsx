import { redirect } from "next/navigation";
import { requireActiveShift } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { getStoreProfile } from "@/lib/settings";
import { nextStockInvoiceNo } from "@/lib/invoice";
import { formatDateTime } from "@/lib/format";
import { Card } from "@/components/ui/card";
import { CorrectionActions } from "@/components/stock/correction-actions";
import { StockInvoiceButton } from "@/components/stock/stock-invoice-view";
import { TransferClient } from "./transfer-client";

export default async function TransferStockPage() {
  const { shift } = await requireActiveShift();
  if (!shift) redirect("/select-branch");

  const [products, stocks, transfers, profile, nextInvoiceNo] = await Promise.all([
    prisma.product.findMany({
      where: { isActive: true },
      orderBy: [{ category: "asc" }, { name: "asc" }],
    }),
    prisma.branchStock.findMany({ where: { branchId: shift.branchId } }),
    prisma.stockTransfer.findMany({
      where: { shiftId: shift.id },
      include: { items: true, user: true },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
    getStoreProfile(),
    nextStockInvoiceNo(prisma, "IN", shift.branch.code),
  ]);

  const stockMap = new Map(stocks.map((s) => [s.productId, s.qty]));
  const brand = { name: profile.brandName, logoUrl: profile.logoDataUrl };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-bold text-stone-900">Transfer Stok Masuk</h1>
        <p className="text-xs text-stone-500">
          {shift.branch.name} &middot; <span className="font-mono">{shift.shiftCode}</span> &middot; Stok awal shift seluruh produk = 0
        </p>
      </div>

      <TransferClient
        nextInvoiceNo={nextInvoiceNo}
        products={products.map((p) => ({
          id: p.id,
          name: p.name,
          category: p.category,
          price: p.price,
          stock: stockMap.get(p.id) ?? 0,
        }))}
      />

      <Card className="overflow-hidden">
        <div className="border-b border-stone-100 px-4 py-3">
          <p className="text-sm font-semibold text-stone-900">Riwayat Transfer Shift Ini</p>
        </div>
        {transfers.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-stone-400">
            Belum ada transfer masuk pada shift ini.
          </p>
        ) : (
          <ul className="divide-y divide-stone-100">
            {transfers.map((t) => (
              <li key={t.id} className="px-4 py-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-stone-900">{t.totalQty} pcs</span>
                  <span className="text-xs text-stone-500">{formatDateTime(t.createdAt)}</span>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center justify-between gap-1.5">
                  <span className="font-mono text-[11px] font-semibold text-brand-700">
                    {t.invoiceNo ?? "-"}
                  </span>
                  <StockInvoiceButton
                    brand={brand}
                    invoice={{
                      invoiceNo: t.invoiceNo ?? "-",
                      type: "IN",
                      createdAt: t.createdAt,
                      branch: shift.branch,
                      shiftId: t.shiftId,
                      shiftCode: shift.shiftCode,
                      officerName: t.user.name,
                      items: t.items.map((i) => ({ productName: i.productName, qty: i.qty })),
                      reference: t.reference,
                    }}
                  />
                </div>
                {t.reference ? <p className="text-xs text-stone-500">Ref: {t.reference}</p> : null}
                <ul className="mt-1 divide-y divide-stone-50">
                  {t.items.map((item) => (
                    <li
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-1 py-1 text-xs text-stone-600"
                    >
                      <span className="min-w-0 truncate">
                        {item.productName} <b>({item.qty})</b>
                      </span>
                      <CorrectionActions
                        kind="TRANSFER"
                        targetId={item.id}
                        productName={item.productName}
                        currentQty={item.qty}
                      />
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
