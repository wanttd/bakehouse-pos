import { redirect } from "next/navigation";
import { requireActiveShift } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { getStoreProfile } from "@/lib/settings";
import { nextStockInvoiceNo } from "@/lib/invoice";
import { formatDateTime } from "@/lib/format";
import { USAGE_LABEL } from "@/lib/constants";
import { Card } from "@/components/ui/card";
import { CorrectionActions } from "@/components/stock/correction-actions";
import { StockInvoiceButton } from "@/components/stock/stock-invoice-view";
import { UsageClient } from "./usage-client";

export default async function UsagePage() {
  const { shift } = await requireActiveShift();
  if (!shift) redirect("/select-branch");

  const [products, stocks, usages, profile, nextInvoiceNo] = await Promise.all([
    prisma.product.findMany({
      where: { isActive: true },
      orderBy: [{ category: "asc" }, { name: "asc" }],
    }),
    prisma.branchStock.findMany({ where: { branchId: shift.branchId } }),
    prisma.stockUsage.findMany({
      where: { shiftId: shift.id },
      include: { user: true },
      orderBy: { createdAt: "desc" },
      take: 60,
    }),
    getStoreProfile(),
    nextStockInvoiceNo(prisma, "OUT", shift.branch.code),
  ]);

  const stockMap = new Map(stocks.map((s) => [s.productId, s.qty]));
  const brand = { name: profile.brandName, logoUrl: profile.logoDataUrl };

  const groupMap = new Map<string, typeof usages>();
  for (const usage of usages) {
    const key = usage.invoiceNo ?? usage.id;
    const list = groupMap.get(key) ?? [];
    list.push(usage);
    groupMap.set(key, list);
  }
  const usageGroups = [...groupMap.values()];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-bold text-stone-900">Pemakaian Barang</h1>
        <p className="text-xs text-stone-500">
          {shift.branch.name} &middot; <span className="font-mono">{shift.shiftCode}</span>{" "}
          &middot; Tester, rusak, atau operasional toko
        </p>
      </div>

      <UsageClient
        nextInvoiceNo={nextInvoiceNo}
        products={products.map((p) => ({
          id: p.id,
          name: p.name,
          stock: stockMap.get(p.id) ?? 0,
        }))}
      />

      <Card className="overflow-hidden">
        <div className="border-b border-stone-100 px-4 py-3">
          <p className="text-sm font-semibold text-stone-900">Riwayat Pemakaian Shift Ini</p>
          <p className="text-xs text-stone-500">Dikelompokkan per nomor invoice (INV-OUT)</p>
        </div>
        {usageGroups.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-stone-400">
            Belum ada pemakaian barang pada shift ini.
          </p>
        ) : (
          <ul className="divide-y divide-stone-100">
            {usageGroups.map((group) => {
              const first = group[0];
              const totalQty = group.reduce((a, u) => a + u.qty, 0);
              return (
                <li key={first.invoiceNo ?? first.id} className="px-4 py-3 text-sm">
                  <div className="flex flex-wrap items-start justify-between gap-1.5">
                    <div className="min-w-0">
                      <p className="font-mono text-[11px] font-semibold text-amber-700">
                        {first.invoiceNo ?? "-"}
                      </p>
                      <p className="text-xs text-stone-500">
                        {totalQty} pcs &middot; {USAGE_LABEL[first.category] ?? first.category}{" "}
                        &middot; {formatDateTime(first.createdAt)}
                      </p>
                      {first.note ? (
                        <p className="truncate text-[11px] text-stone-400">{first.note}</p>
                      ) : null}
                    </div>
                    <StockInvoiceButton
                      brand={brand}
                      invoice={{
                        invoiceNo: first.invoiceNo ?? "-",
                        type: "OUT",
                        createdAt: first.createdAt,
                        branch: shift.branch,
                        shiftId: first.shiftId,
                        shiftCode: shift.shiftCode,
                        officerName: first.user.name,
                        items: group.map((u) => ({ productName: u.productName, qty: u.qty })),
                        note: first.note,
                        category: first.category,
                      }}
                    />
                  </div>
                  <ul className="mt-1 divide-y divide-stone-50">
                    {group.map((u) => (
                      <li
                        key={u.id}
                        className="flex flex-wrap items-center justify-between gap-1 py-1 text-xs text-stone-600"
                      >
                        <span className="min-w-0 truncate">
                          {u.productName} <b>({u.qty})</b>
                        </span>
                        <CorrectionActions
                          kind="USAGE"
                          targetId={u.id}
                          productName={u.productName}
                          currentQty={u.qty}
                        />
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
