import { redirect } from "next/navigation";
import Link from "next/link";
import { ReceiptText, Filter } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { getActiveShift, requireUser } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { getActiveBranchIds } from "@/lib/branches";
import { getReceiptConfig, getStoreProfile } from "@/lib/settings";
import { ROLE } from "@/lib/constants";
import { formatDateTime, endOfWibDay, startOfWibDay, todayWibKey } from "@/lib/format";
import { formatRupiah } from "@/lib/safe-number";
import { Badge, Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { TransactionCard, type TxListItem } from "./transaction-card";
import { SendSummaryButton } from "./send-summary-button";
import { MoveShiftBranchButton } from "./move-shift-branch";

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const isAdmin = user.role === ROLE.SUPER_ADMIN;
  const shift = isAdmin ? null : await getActiveShift(user.id);
  if (!isAdmin && !shift) redirect("/select-branch");
  const activeBranchIds = await getActiveBranchIds();

  const params = await searchParams;
  const branchId = typeof params.branchId === "string" ? params.branchId : "";
  const status = typeof params.status === "string" ? params.status : "";
  const fromParam = typeof params.from === "string" ? params.from : null;
  const toParam = typeof params.to === "string" ? params.to : null;
  const from = fromParam ?? todayWibKey();
  const to = toParam ?? todayWibKey();
  const q = typeof params.q === "string" ? params.q.trim() : "";

  const where: Prisma.TransactionWhereInput = {};
  if (isAdmin) {
    where.branchId = branchId && activeBranchIds.includes(branchId)
      ? branchId
      : { in: activeBranchIds };
    if (status) where.status = status;
    if (from || to) {
      where.createdAt = {
        ...(from ? { gte: startOfWibDay(from) } : {}),
        ...(to ? { lte: endOfWibDay(to) } : {}),
      };
    }
    if (q) {
      where.OR = [
        { invoiceNo: { contains: q } },
        { cashier: { name: { contains: q } } },
        { customerWhatsapp: { contains: q } },
      ];
    }
  } else if (shift) {
    where.shiftId = shift.id;
  }

  const [transactions, branches, config, activeShifts, pendingCount, profile] = await Promise.all([
    prisma.transaction.findMany({
      where,
      include: { items: true, branch: true, cashier: true, shift: true },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    isAdmin ? prisma.branch.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }) : Promise.resolve([]),
    getReceiptConfig(),
    isAdmin
      ? prisma.shift.findMany({
          where: { status: "ACTIVE", branchId: { in: activeBranchIds } },
          include: { branch: true, cashier: true },
          orderBy: { openedAt: "asc" },
        })
      : Promise.resolve([]),
    isAdmin
      ? prisma.transaction.count({
          where: {
            status: { in: ["EDIT_PENDING", "VOID_PENDING"] },
            branchId: { in: activeBranchIds },
          },
        })
      : Promise.resolve(0),
    getStoreProfile(),
  ]);

  const shiftTotals = activeShifts.length
    ? await prisma.transaction.groupBy({
        by: ["shiftId"],
        where: {
          shiftId: { in: activeShifts.map((s) => s.id) },
          status: { not: "VOIDED" },
        },
        _sum: { total: true },
        _count: { _all: true },
      })
    : [];
  const shiftTotalsMap = new Map(shiftTotals.map((s) => [s.shiftId, s]));

  const runningOmset = transactions
    .filter((t) => t.status !== "VOIDED")
    .reduce((acc, t) => acc + t.total, 0);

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

  const items: TxListItem[] = transactions.map((t) => ({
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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-stone-900">Transaksi</h1>
          <p className="text-xs text-stone-500">
            {isAdmin ? "Semua cabang & histori shift" : `${shift?.branch.name} - shift aktif`}
          </p>
        </div>
        {isAdmin && pendingCount > 0 ? (
          <Link
            href="/transactions?status=EDIT_PENDING"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 text-xs font-medium text-amber-800"
          >
            <ReceiptText className="h-4 w-4 shrink-0" />
            {pendingCount} menunggu persetujuan
          </Link>
        ) : null}
      </div>

      {!isAdmin && shift ? (
        <Card className="space-y-2 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-stone-900">
                Shift Aktif &middot; {shift.branch.name}
              </p>
              <p className="text-xs text-stone-500">
                {shift.shiftCode ?? "-"} &middot; {shift.cashier.name} &middot; Buka{" "}
                {formatDateTime(shift.openedAt)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[10px] uppercase text-stone-500">Omset Berjalan</p>
              <p className="text-base font-bold text-brand-700">{formatRupiah(runningOmset)}</p>
            </div>
          </div>
          <SendSummaryButton
            shiftId={shift.id}
            label="Kirim Laporan Sementara"
            brand={{ name: profile.brandName, logoUrl: profile.logoDataUrl }}
          />
        </Card>
      ) : null}

      {isAdmin ? (
        <Card className="p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-stone-900">Shift Sedang Aktif per Cabang</p>
            <Badge className="border-emerald-200 bg-emerald-50 text-emerald-700">
              {activeShifts.length} aktif
            </Badge>
          </div>
          {activeShifts.length === 0 ? (
            <p className="text-sm text-stone-400">Tidak ada shift aktif.</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {activeShifts.map((s) => {
                const totals = shiftTotalsMap.get(s.id);
                return (
                  <div key={s.id} className="rounded-xl border border-stone-200 p-3">
                    <p className="truncate text-sm font-semibold text-stone-900">{s.branch.name}</p>
                    <p className="text-xs text-stone-500">
                      {s.cashier.name} &middot; {formatDateTime(s.openedAt)}
                    </p>
                    <p className="mt-1 text-xs text-stone-600">
                      Omset: <b>{formatRupiah(totals?._sum.total ?? 0)}</b> &middot;{" "}
                      {totals?._count._all ?? 0} transaksi
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <SendSummaryButton
                        shiftId={s.id}
                        label="Kirim Laporan Sementara"
                        brand={{ name: profile.brandName, logoUrl: profile.logoDataUrl }}
                      />
                      <MoveShiftBranchButton
                        shiftId={s.id}
                        shiftCode={s.shiftCode ?? "-"}
                        cashierName={s.cashier.name}
                        currentBranchId={s.branchId}
                        currentBranchName={s.branch.name}
                        branches={branches.map((b) => ({ id: b.id, name: b.name }))}
                        busyBranchIds={activeShifts.map((item) => item.branchId)}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      ) : null}

      {isAdmin ? (
        <Card className="p-3">
          <form className="grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
            <div className="lg:col-span-2">
              <Input name="q" defaultValue={q} placeholder="Cari no. struk / kasir / no. WA" />
            </div>
            <Select name="branchId" defaultValue={branchId} aria-label="Cabang">
              <option value="">Semua Cabang</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
            <Select name="status" defaultValue={status} aria-label="Status">
              <option value="">Semua Status</option>
              <option value="COMPLETED">Selesai (Valid)</option>
              <option value="EDIT_PENDING">Menunggu Edit</option>
              <option value="VOID_PENDING">Menunggu Batal</option>
              <option value="EDITED">Diubah</option>
              <option value="VOIDED">Dibatalkan / Void</option>
            </Select>
            <div className="min-w-0 sm:col-span-2 lg:col-span-2">
              <Label className="text-xs text-stone-500">Periode Tanggal</Label>
              <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="min-w-0">
                  <span className="mb-0.5 block text-[10px] font-medium uppercase tracking-wide text-stone-400">
                    Dari
                  </span>
                  <Input
                    type="date"
                    name="from"
                    defaultValue={from}
                    aria-label="Dari tanggal"
                    className="min-w-0 max-w-full"
                  />
                </div>
                <div className="min-w-0">
                  <span className="mb-0.5 block text-[10px] font-medium uppercase tracking-wide text-stone-400">
                    Sampai
                  </span>
                  <Input
                    type="date"
                    name="to"
                    defaultValue={to}
                    aria-label="Sampai tanggal"
                    className="min-w-0 max-w-full"
                  />
                </div>
              </div>
            </div>
            <div className="flex gap-2 sm:col-span-2 lg:col-span-6">
              <Button type="submit" size="sm">
                <Filter className="h-4 w-4" />
                Terapkan Filter
              </Button>
              <Link
                href="/transactions"
                className="inline-flex h-9 items-center rounded-xl px-3 text-sm text-stone-500 hover:bg-stone-100"
              >
                Reset
              </Link>
            </div>
          </form>
        </Card>
      ) : null}

      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-12 text-center">
          <ReceiptText className="mx-auto h-8 w-8 text-stone-300" />
          <p className="mt-2 text-sm font-medium text-stone-600">Belum ada transaksi.</p>
          <p className="text-xs text-stone-400">Transaksi akan muncul di sini secara real-time.</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((tx) => (
            <TransactionCard
              key={tx.id}
              tx={tx}
              isAdmin={isAdmin}
              receiptConfig={receiptConfig}
            />
          ))}
        </div>
      )}
    </div>
  );
}
