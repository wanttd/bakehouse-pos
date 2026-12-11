import Link from "next/link";
import { Bell, Inbox } from "lucide-react";
import { requireAdmin } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { getActiveBranchIds } from "@/lib/branches";
import { getReceiptConfig, getStoreProfile } from "@/lib/settings";
import { Badge, Card } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import type { StockInvoiceData } from "@/components/stock/stock-invoice-view";
import { OpnameVerificationCard } from "./opname-verification-card";
import { TransactionCard, type TxListItem } from "../transactions/transaction-card";
import {
  StockApprovalsClient,
  type StockHistoryGroup,
} from "../stock/approvals/approvals-client";

const KATEGORI = [
  { value: "all", label: "Semua Pengajuan" },
  { value: "transaksi", label: "Transaksi" },
  { value: "transfer", label: "Transfer Masuk" },
  { value: "pemakaian", label: "Pemakaian Barang" },
  { value: "opname", label: "Selisih Opname" },
];

export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const kategori = typeof params.kategori === "string" ? params.kategori : "all";
  const activeBranchIds = await getActiveBranchIds();

  const [
    pendingTransactions,
    stockRequests,
    transferItems,
    usageItems,
    branches,
    users,
    config,
    profile,
    pendingOpnameShifts,
  ] = await Promise.all([
    prisma.transaction.findMany({
      where: {
        status: { in: ["EDIT_PENDING", "VOID_PENDING"] },
        branchId: { in: activeBranchIds },
      },
      include: { items: true, branch: true, cashier: true, shift: true },
      orderBy: { requestedAt: "desc" },
    }),
    prisma.stockCorrectionRequest.findMany({
      where: { branchId: { in: activeBranchIds } },
      orderBy: { createdAt: "desc" },
      take: 150,
    }),
    prisma.stockTransferItem.findMany({
      where: { transfer: { branchId: { in: activeBranchIds } } },
      include: { transfer: true },
      orderBy: { transfer: { createdAt: "desc" } },
      take: 80,
    }),
    prisma.stockUsage.findMany({
      where: { branchId: { in: activeBranchIds } },
      orderBy: { createdAt: "desc" },
      take: 80,
    }),
    prisma.branch.findMany({ where: { isActive: true } }),
    prisma.user.findMany({ select: { id: true, name: true } }),
    getReceiptConfig(),
    getStoreProfile(),
    prisma.shift.findMany({
      where: { opnameStatus: "PENDING", branchId: { in: activeBranchIds } },
      include: { branch: true, cashier: true, opnames: true },
      orderBy: { closedAt: "desc" },
    }),
  ]);

  const branchMap = new Map(branches.map((b) => [b.id, b]));
  const userMap = new Map(users.map((u) => [u.id, u.name]));
  const brand = { name: profile.brandName, logoUrl: profile.logoDataUrl };

  function invoiceForTransfer(transferId: string): StockInvoiceData | null {
    const group = transferItems.filter((i) => i.transferId === transferId);
    if (group.length === 0) return null;
    const transfer = group[0].transfer;
    const branch = branchMap.get(transfer.branchId);
    return {
      invoiceNo: transfer.invoiceNo ?? "-",
      type: "IN",
      createdAt: transfer.createdAt.toISOString(),
      branch: branch
        ? { name: branch.name, code: branch.code, address: branch.address, phone: branch.phone }
        : { name: "-", code: "-" },
      shiftId: transfer.shiftId,
      officerName: userMap.get(transfer.userId) ?? "-",
      items: group.map((i) => ({ productName: i.productName, qty: i.qty })),
      reference: transfer.reference,
    };
  }

  function invoiceForTransferItem(itemId: string): StockInvoiceData | null {
    const item = transferItems.find((i) => i.id === itemId);
    return item ? invoiceForTransfer(item.transferId) : null;
  }

  function invoiceForUsage(usageId: string): StockInvoiceData | null {
    const usage = usageItems.find((u) => u.id === usageId);
    if (!usage) return null;
    const group = usage.invoiceNo
      ? usageItems.filter((u) => u.invoiceNo === usage.invoiceNo)
      : [usage];
    const branch = branchMap.get(usage.branchId);
    return {
      invoiceNo: usage.invoiceNo ?? "-",
      type: "OUT",
      createdAt: usage.createdAt.toISOString(),
      branch: branch
        ? { name: branch.name, code: branch.code, address: branch.address, phone: branch.phone }
        : { name: "-", code: "-" },
      shiftId: usage.shiftId,
      officerName: userMap.get(usage.userId) ?? "-",
      items: group.map((g) => ({ productName: g.productName, qty: g.qty })),
      note: usage.note,
      category: usage.category,
    };
  }

  const stockMapped = stockRequests.map((r) => ({
    id: r.id,
    kind: r.kind,
    action: r.action,
    productName: r.productName,
    originalQty: r.originalQty,
    proposedQty: r.proposedQty,
    reason: r.reason,
    status: r.status,
    branchName: branchMap.get(r.branchId)?.name ?? "-",
    requesterName: userMap.get(r.requesterId) ?? "-",
    creatorName: r.decidedById ? userMap.get(r.decidedById) ?? "-" : null,
    decisionNote: r.decisionNote,
    decidedAt: r.decidedAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
    invoice:
      r.kind === "TRANSFER" ? invoiceForTransferItem(r.targetId) : invoiceForUsage(r.targetId),
  }));

  const transferGroups = new Map<string, typeof transferItems>();
  for (const item of transferItems) {
    const list = transferGroups.get(item.transferId) ?? [];
    list.push(item);
    transferGroups.set(item.transferId, list);
  }
  const transferHistory: StockHistoryGroup[] = [...transferGroups.entries()].map(
    ([transferId, group]) => {
      const transfer = group[0].transfer;
      return {
        groupId: transferId,
        kind: "TRANSFER" as const,
        invoiceNo: transfer.invoiceNo ?? "-",
        createdAt: transfer.createdAt.toISOString(),
        branchName: branchMap.get(transfer.branchId)?.name ?? "-",
        officerName: userMap.get(transfer.userId) ?? "-",
        reference: transfer.reference,
        totalQty: group.reduce((a, i) => a + i.qty, 0),
        items: group.map((i) => ({ id: i.id, productName: i.productName, qty: i.qty })),
        invoice: invoiceForTransfer(transferId) as StockInvoiceData,
      };
    }
  );

  const usageGroups = new Map<string, typeof usageItems>();
  for (const usage of usageItems) {
    const key = usage.invoiceNo ?? usage.id;
    const list = usageGroups.get(key) ?? [];
    list.push(usage);
    usageGroups.set(key, list);
  }
  const usageHistory: StockHistoryGroup[] = [...usageGroups.entries()].map(([key, group]) => {
    const first = group[0];
    return {
      groupId: key,
      kind: "USAGE" as const,
      invoiceNo: first.invoiceNo ?? "-",
      createdAt: first.createdAt.toISOString(),
      branchName: branchMap.get(first.branchId)?.name ?? "-",
      officerName: userMap.get(first.userId) ?? "-",
      category: first.category,
      note: first.note,
      totalQty: group.reduce((a, u) => a + u.qty, 0),
      items: group.map((u) => ({ id: u.id, productName: u.productName, qty: u.qty })),
      invoice: invoiceForUsage(first.id) as StockInvoiceData,
    };
  });

  const pendingStock = stockMapped.filter((r) => r.status === "PENDING");
  const transferPending = pendingStock.filter((r) => r.kind === "TRANSFER");
  const usagePending = pendingStock.filter((r) => r.kind === "USAGE");
  const totalPending =
    pendingTransactions.length + pendingStock.length + pendingOpnameShifts.length;

  const receiptConfig = {
    paperWidth: config.paperWidth,
    dividerStyle: config.dividerStyle,
    fontSize: config.fontSize,
    showLogo: config.showLogo,
    logoUrl: config.logoUrl,
    headerTitle: config.headerTitle,
    headerSubtitle: config.headerSubtitle,
    showBranchAddress: config.showBranchAddress,
    showBranchPhone: config.showBranchPhone,
    showInvoiceNo: config.showInvoiceNo,
    showCashier: config.showCashier,
    showCustomerWa: config.showCustomerWa,
    showPaymentMethod: config.showPaymentMethod,
    showItemCount: config.showItemCount,
    footerMessage: config.footerMessage,
    socialMedia: config.socialMedia,
    showQr: config.showQr,
    qrUrl: config.qrUrl,
  };

  const txList: TxListItem[] = pendingTransactions.map((t) => ({
    id: t.id,
    invoiceNo: t.invoiceNo,
    status: t.status,
    paymentMethod: t.paymentMethod,
    subtotal: t.subtotal,
    discountTotal: t.discountTotal,
    discountLabel: t.discountLabel,
    total: t.total,
    paidAmount: t.paidAmount,
    changeAmount: t.changeAmount,
    qrisRef: t.qrisRef,
    customerWhatsapp: t.customerWhatsapp,
    createdAt: t.createdAt.toISOString(),
    branch: t.branch,
    cashierName: t.cashier.name,
    shiftCode: t.shift.shiftCode,
    items: t.items.map((i) => ({
      productId: i.productId,
      productName: i.productName,
      qty: i.qty,
      unitPrice: i.unitPrice,
      subtotal: i.subtotal,
    })),
    requestType: t.requestType,
    requestReason: t.requestReason,
    decisionNote: t.decisionNote,
    snapshot: t.snapshot,
  }));

  const showTx = kategori === "all" || kategori === "transaksi";
  const showStock = kategori === "all" || kategori === "transfer" || kategori === "pemakaian";
  const showOpname = kategori === "all" || kategori === "opname";
  const filteredStockPending =
    kategori === "transfer"
      ? transferPending
      : kategori === "pemakaian"
        ? usagePending
        : pendingStock;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-bold text-stone-900">
            <Bell className="h-5 w-5 shrink-0 text-brand-600" />
            Notifikasi
          </h1>
          <p className="text-xs text-stone-500">
            Pusat persetujuan transaksi, transfer masuk & pemakaian barang
          </p>
        </div>
        <Badge
          className={
            totalPending > 0
              ? "border-rose-200 bg-rose-100 text-rose-700"
              : "border-stone-200 bg-stone-100 text-stone-500"
          }
        >
          {totalPending} pengajuan pending
        </Badge>
      </div>

      <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
        {KATEGORI.map((k) => {
          const count =
            k.value === "transaksi"
              ? pendingTransactions.length
              : k.value === "transfer"
                ? transferPending.length
                : k.value === "pemakaian"
                  ? usagePending.length
                  : k.value === "opname"
                    ? pendingOpnameShifts.length
                    : totalPending;
          return (
            <Link
              key={k.value}
              href={`/notifications?kategori=${k.value}`}
              className={cn(
                "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium",
                kategori === k.value
                  ? "border-brand-600 bg-brand-600 text-white"
                  : "border-stone-200 bg-white text-stone-600"
              )}
            >
              {k.label}
              <span
                className={cn(
                  "rounded-full px-1.5 text-[10px] font-bold",
                  kategori === k.value ? "bg-white/20" : "bg-stone-100 text-stone-500"
                )}
              >
                {count}
              </span>
            </Link>
          );
        })}
      </div>

      {showTx ? (
        <section className="space-y-2">
          <p className="text-sm font-semibold text-stone-900">Pengajuan Transaksi</p>
          {txList.length === 0 ? (
            <Card className="flex flex-col items-center gap-1 p-6 text-center text-sm text-stone-400">
              <Inbox className="h-6 w-6" />
              Tidak ada pengajuan edit/void transaksi.
            </Card>
          ) : (
            txList.map((tx) => (
              <TransactionCard key={tx.id} tx={tx} isAdmin receiptConfig={receiptConfig} />
            ))
          )}
        </section>
      ) : null}

      {showStock ? (
        <section className="space-y-2">
          <p className="text-sm font-semibold text-stone-900">
            Pengajuan Stok & Riwayat Mutasi
          </p>
          <StockApprovalsClient
            brand={brand}
            pending={filteredStockPending}
            requestHistory={stockMapped.filter((r) => r.status !== "PENDING").slice(0, 60)}
            transferHistory={transferHistory}
            usageHistory={usageHistory}
          />
        </section>
      ) : null}

      {showOpname ? (
        <section className="space-y-2">
          <p className="text-sm font-semibold text-stone-900">Verifikasi Selisih Opname</p>
          {pendingOpnameShifts.length === 0 ? (
            <Card className="p-4 text-center text-sm text-stone-400">
              Tidak ada selisih opname yang menunggu verifikasi.
            </Card>
          ) : (
            pendingOpnameShifts.map((s) => (
              <OpnameVerificationCard
                key={s.id}
                shiftId={s.id}
                shiftCode={s.shiftCode ?? "-"}
                branchName={s.branch.name}
                cashierName={s.cashier.name}
                closedAt={s.closedAt?.toISOString() ?? null}
                rows={s.opnames
                  .filter((o) => o.variance !== 0)
                  .map((o) => ({
                    productName: o.productName,
                    systemStock: o.systemStock,
                    physicalStock: o.physicalStock,
                    variance: o.variance,
                    note: o.note,
                  }))}
              />
            ))
          )}
        </section>
      ) : null}
    </div>
  );
}
