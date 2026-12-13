import { redirect } from "next/navigation";
import Link from "next/link";
import { BarChart3, CalendarDays, FileSpreadsheet, Filter, Lock } from "lucide-react";
import { getActiveShift, requireUser } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { ROLE, USAGE_LABEL } from "@/lib/constants";
import {
  endOfWibDay,
  formatDateTime,
  startOfWibDay,
  todayWibKey,
  wibHour,
} from "@/lib/format";
import { getStoreProfile } from "@/lib/settings";
import { getActiveBranchIds } from "@/lib/branches";
import { groupSalesByPayment } from "@/lib/report-payments";
import { formatRupiah } from "@/lib/safe-number";
import type { ShiftSummary } from "@/lib/shift-summary";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { ReportJpegExport } from "./report-jpeg-export";
import { ShiftReportHistory } from "./shift-report-history";

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const isAdmin = user.role === ROLE.SUPER_ADMIN;
  const shift = isAdmin ? null : await getActiveShift(user.id);
  if (!isAdmin && !shift) redirect("/select-branch");

  const params = await searchParams;
  const from = typeof params.from === "string" && params.from ? params.from : todayWibKey();
  const to = typeof params.to === "string" && params.to ? params.to : todayWibKey();
  const branchFilter = typeof params.branchId === "string" ? params.branchId : "";
  const shiftFilter = typeof params.shiftId === "string" ? params.shiftId : "";

  const activeBranchIds = await getActiveBranchIds();
  const lockedBranchId = isAdmin
    ? branchFilter && activeBranchIds.includes(branchFilter)
      ? branchFilter
      : undefined
    : shift?.branchId;
  const scopeBranchIds = lockedBranchId ? [lockedBranchId] : activeBranchIds;
  const dateWhere = { gte: startOfWibDay(from), lte: endOfWibDay(to) };

  const shiftOptionsRaw = await prisma.shift.findMany({
    where: {
      branchId: { in: scopeBranchIds },
      OR: [{ openedAt: dateWhere }, { closedAt: dateWhere }],
    },
    include: { branch: true, cashier: true },
    orderBy: { openedAt: "desc" },
    take: 200,
  });
  const selectedShift = shiftOptionsRaw.find((s) => s.id === shiftFilter) ?? null;
  const effectiveShiftId = selectedShift?.id;

  const [transactions, usages, closedShifts, branches, lockedBranch, profile] =
    await Promise.all([
    prisma.transaction.findMany({
      where: {
        status: { not: "VOIDED" },
        createdAt: dateWhere,
        branchId: { in: scopeBranchIds },
        ...(effectiveShiftId ? { shiftId: effectiveShiftId } : {}),
      },
      include: { items: true },
    }),
    prisma.stockUsage.findMany({
      where: {
        createdAt: dateWhere,
        branchId: { in: scopeBranchIds },
        ...(effectiveShiftId ? { shiftId: effectiveShiftId } : {}),
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.shift.findMany({
      where: effectiveShiftId
        ? { id: effectiveShiftId }
        : {
            status: "CLOSED",
            closedAt: dateWhere,
            branchId: { in: scopeBranchIds },
          },
      include: { branch: true, cashier: true, opnames: true },
      orderBy: { closedAt: "desc" },
    }),
    isAdmin
      ? prisma.branch.findMany({ where: { isActive: true }, orderBy: { name: "asc" } })
      : Promise.resolve([]),
    !isAdmin && shift
      ? prisma.branch.findUnique({ where: { id: shift.branchId } })
      : Promise.resolve(null),
    getStoreProfile(),
  ]);

  const gross = transactions.reduce((a, t) => a + t.subtotal, 0);
  const discount = transactions.reduce((a, t) => a + t.discountTotal, 0);
  const net = transactions.reduce((a, t) => a + t.total, 0);
  const cash = transactions
    .filter((t) => t.paymentMethod === "CASH")
    .reduce((a, t) => a + t.total, 0);
  const qris = transactions
    .filter((t) => t.paymentMethod === "QRIS")
    .reduce((a, t) => a + t.total, 0);

  const productMap = new Map<string, { name: string; qty: number; total: number }>();
  for (const tx of transactions) {
    for (const item of tx.items) {
      const prev = productMap.get(item.productId) ?? { name: item.productName, qty: 0, total: 0 };
      prev.qty += item.qty;
      prev.total += item.subtotal;
      productMap.set(item.productId, prev);
    }
  }
  const productRows = [...productMap.values()].sort((a, b) => b.qty - a.qty);

  const usageCategoryTotals = new Map<string, number>();
  for (const u of usages) {
    usageCategoryTotals.set(u.category, (usageCategoryTotals.get(u.category) ?? 0) + u.qty);
  }
  const totalUsage = usages.reduce((a, u) => a + u.qty, 0);

  const totalVouchers = closedShifts.reduce((a, s) => a + s.vouchersDistributed, 0);

  const opnameRows = closedShifts.flatMap((s) =>
    s.opnames.map((o) => ({
      id: o.id,
      shiftClosed: s.closedAt,
      branchName: s.branch.name,
      cashierName: s.cashier.name,
      productName: o.productName,
      initialStock: o.initialStock,
      transferredIn: o.transferredIn,
      soldQty: o.soldQty,
      usageQty: o.usageQty,
      systemStock: o.systemStock,
      physicalStock: o.physicalStock,
      variance: o.variance,
      note: o.note,
      opnameStatus: s.opnameStatus,
      opnameAdminNote: s.opnameAdminNote,
    }))
  );
  const opnameVarianceItems = opnameRows.filter((r) => r.variance !== 0).length;
  const opnameMatchItems = opnameRows.filter((r) => r.variance === 0).length;
  const opnameTotalVariance = opnameRows.reduce((a, r) => a + r.variance, 0);

  const opnameStatuses = new Set(closedShifts.map((s) => s.opnameStatus));
  const consolidatedOpnameStatus =
    closedShifts.length === 0 || [...opnameStatuses].every((s) => s === "BALANCE" || s === "NONE")
      ? "BALANCE"
      : opnameStatuses.has("PENDING")
        ? "PENDING"
        : opnameStatuses.has("VERIFIED")
          ? opnameStatuses.has("BALANCE")
            ? "MIXED"
            : "VERIFIED"
          : "PENDING";
  const consolidatedAdminNotes =
    [...new Set(closedShifts.map((s) => s.opnameAdminNote).filter(Boolean))].join(" \u00b7 ") ||
    null;

  // ---------- Laporan konsolidasi untuk ekspor .JPEG (format identik tutup shift) ----------
  const openingCashTotal = closedShifts.reduce((a, s) => a + s.openingCash, 0);
  const actualModalTotal = closedShifts.reduce((a, s) => a + (s.actualModalCash ?? 0), 0);
  const actualSalesTotal = closedShifts.reduce((a, s) => a + (s.actualCashSales ?? 0), 0);
  const expectedCashTotal = openingCashTotal + cash;
  const actualCashTotal = actualModalTotal + actualSalesTotal;

  const moveMap = new Map<
    string,
    {
      productId: string;
      productName: string;
      category: string;
      price: number;
      initialStock: number;
      transferredIn: number;
      soldQty: number;
      soldTotal: number;
      usageQty: number;
    }
  >();
  function moveEntry(name: string) {
    return (
      moveMap.get(name) ?? {
        productId: name,
        productName: name,
        category: "-",
        price: 0,
        initialStock: 0,
        transferredIn: 0,
        soldQty: 0,
        soldTotal: 0,
        usageQty: 0,
      }
    );
  }
  for (const r of opnameRows) {
    const prev = moveEntry(r.productName);
    prev.transferredIn += r.transferredIn;
    moveMap.set(r.productName, prev);
  }
  for (const p of productRows) {
    const prev = moveEntry(p.name);
    prev.soldQty += p.qty;
    prev.soldTotal += p.total;
    moveMap.set(p.name, prev);
  }
  for (const u of usages) {
    const prev = moveEntry(u.productName);
    prev.usageQty += u.qty;
    moveMap.set(u.productName, prev);
  }
  const consolidatedProductRows = [...moveMap.values()]
    .map((r) => ({ ...r, systemStock: Math.max(0, r.transferredIn - r.soldQty - r.usageQty) }))
    .sort((a, b) => a.productName.localeCompare(b.productName));

  const opnameMap = new Map<string, ShiftSummary["opnameRows"][number]>();
  for (const r of opnameRows) {
    const prev = opnameMap.get(r.productName);
    if (prev) {
      prev.transferredIn += r.transferredIn;
      prev.soldQty += r.soldQty;
      prev.usageQty += r.usageQty;
      prev.systemStock += r.systemStock;
      prev.physicalStock = (prev.physicalStock ?? 0) + r.physicalStock;
      prev.variance = (prev.variance ?? 0) + r.variance;
    } else {
      opnameMap.set(r.productName, {
        productId: r.productName,
        productName: r.productName,
        initialStock: 0,
        transferredIn: r.transferredIn,
        soldQty: r.soldQty,
        usageQty: r.usageQty,
        systemStock: r.systemStock,
        physicalStock: r.physicalStock,
        variance: r.variance,
        note: null,
      });
    }
  }

  const hourMap = new Map<number, number>();
  for (const t of transactions) {
    const hour = wibHour(t.createdAt);
    hourMap.set(hour, (hourMap.get(hour) ?? 0) + t.total);
  }
  const hourly = [...hourMap.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([hour, total]) => ({ hour, total }));
  const peakHour = hourly.length
    ? hourly.reduce((best, cur) => (cur.total > best.total ? cur : best)).hour
    : null;

  const consolidatedSummary: ShiftSummary = {
    shift: {
      id: selectedShift?.id ?? "rekap",
      shiftCode: selectedShift?.shiftCode ?? "REKAP",
      status: selectedShift?.status ?? "CLOSED",
      openedAt: selectedShift?.openedAt ?? startOfWibDay(from),
      closedAt: selectedShift?.closedAt ?? endOfWibDay(to),
      openingCash: openingCashTotal,
      actualModalCash: actualModalTotal,
      actualCashSales: actualSalesTotal,
      vouchersDistributed: totalVouchers,
      voucherNote: null,
      opnameStatus: consolidatedOpnameStatus,
      opnameAdminNote: consolidatedAdminNotes,
      opnameVerifiedAt: null,
      telegramStatus: null,
    },
    branch: selectedShift
      ? {
          id: selectedShift.branchId,
          name: selectedShift.branch.name,
          address: selectedShift.branch.address,
          phone: selectedShift.branch.phone,
        }
      : {
          id: branchFilter,
          name: branchFilter
            ? branches.find((b) => b.id === branchFilter)?.name ?? "Cabang Terpilih"
            : "Semua Cabang",
          address: null,
          phone: null,
        },
    cashier: selectedShift
      ? { id: selectedShift.cashierId, name: selectedShift.cashier.name, username: "-" }
      : { id: "", name: "Semua Kasir", username: "-" },
    totals: {
      gross,
      discount,
      net,
      cashSales: cash,
      qrisSales: qris,
      expectedCash: expectedCashTotal,
      actualCash: actualCashTotal,
      variance: actualCashTotal - expectedCashTotal,
      varianceModal: actualModalTotal - openingCashTotal,
      varianceSales: actualSalesTotal - cash,
      txCount: transactions.length,
      itemCount: productRows.reduce((a, p) => a + p.qty, 0),
      transferQty: consolidatedProductRows.reduce((a, r) => a + r.transferredIn, 0),
      usageQty: totalUsage,
    },
    productRows: consolidatedProductRows,
    soldProducts: productRows.map((p) => ({
      productId: p.name,
      productName: p.name,
      qty: p.qty,
      total: p.total,
    })),
    salesByPayment: groupSalesByPayment(transactions),
    usageRows: usages.map((u) => ({
      id: u.id,
      productName: u.productName,
      qty: u.qty,
      category: u.category,
      note: u.note,
      createdAt: u.createdAt,
    })),
    usageByCategory: Object.fromEntries(usageCategoryTotals.entries()),
    hourly,
    peakHour,
    pendingRequests: 0,
    opnameRows: [...opnameMap.values()],
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-stone-900">Laporan</h1>
          <p className="text-xs text-stone-500">
            {isAdmin ? "Semua cabang / filter cabang" : `Terkunci: ${lockedBranch?.name ?? shift?.branch.name}`}
          </p>
        </div>
        {!isAdmin ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3 py-1 text-xs text-stone-600">
            <Lock className="h-3.5 w-3.5 shrink-0" />
            Cabang terkunci
          </span>
        ) : null}
      </div>

      <Card className="p-3">
        <form className="grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
          <div className="sm:col-span-2 lg:col-span-2">
            <Label className="text-xs text-stone-500">Periode Tanggal Shift</Label>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <span className="mb-0.5 block text-[10px] font-medium uppercase tracking-wide text-stone-400">
                  Dari
                </span>
                <div className="relative">
                  <CalendarDays className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 shrink-0 -translate-y-1/2 text-stone-400" />
                  <Input
                    type="date"
                    name="from"
                    defaultValue={from}
                    aria-label="Dari tanggal"
                    className="pl-8"
                  />
                </div>
              </div>
              <div>
                <span className="mb-0.5 block text-[10px] font-medium uppercase tracking-wide text-stone-400">
                  Sampai
                </span>
                <div className="relative">
                  <CalendarDays className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 shrink-0 -translate-y-1/2 text-stone-400" />
                  <Input
                    type="date"
                    name="to"
                    defaultValue={to}
                    aria-label="Sampai tanggal"
                    className="pl-8"
                  />
                </div>
              </div>
            </div>
          </div>
          {isAdmin ? (
            <Select name="branchId" defaultValue={branchFilter} aria-label="Cabang">
              <option value="">Semua Cabang</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
          ) : (
            <div className="flex h-11 items-center gap-2 rounded-xl border border-stone-200 bg-stone-100 px-3 text-sm text-stone-500">
              <Lock className="h-4 w-4 shrink-0" />
              <span className="truncate">{lockedBranch?.name ?? "-"}</span>
            </div>
          )}
          <Select name="shiftId" defaultValue={effectiveShiftId ?? ""} aria-label="ID Shift" id="shift-filter">
            <option value="">Semua ID Shift</option>
            {shiftOptionsRaw.map((s) => (
              <option key={s.id} value={s.id}>
                {s.shiftCode ?? s.id.slice(0, 10)} ({s.status === "ACTIVE" ? "Aktif" : "Tutup"})
              </option>
            ))}
          </Select>
          <Button type="submit" size="md">
            <Filter className="h-4 w-4" />
            Terapkan
          </Button>
          <Link
            href="/reports"
            className="inline-flex h-11 items-center justify-center rounded-xl border border-stone-200 bg-white px-3 text-sm text-stone-500 hover:bg-stone-50"
          >
            Reset Filter
          </Link>
        </form>
      </Card>

      {selectedShift ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-3 py-2 text-xs text-brand-800">
          <span className="font-semibold">Filter ID Shift aktif:</span>
          <span className="font-mono">{selectedShift.shiftCode}</span>
          <span>
            &middot; {selectedShift.branch.name} &middot; {selectedShift.cashier.name}
          </span>
        </div>
      ) : null}

      {isAdmin ? (
        <div className="flex flex-wrap gap-2">
          <ReportJpegExport
            summary={consolidatedSummary}
            brand={{ name: profile.brandName, logoUrl: profile.logoDataUrl }}
            from={from}
            to={to}
          />
          <Link
            href={`/api/reports/export?from=${from}&to=${to}${branchFilter ? `&branchId=${branchFilter}` : ""}${effectiveShiftId ? `&shiftId=${effectiveShiftId}` : ""}`}
          >
            <Button type="button" size="sm" variant="outline">
              <FileSpreadsheet className="h-4 w-4 shrink-0" />
              Unduh Excel (.XLSX)
            </Button>
          </Link>
        </div>
      ) : null}

      <ShiftReportHistory
        brand={{ name: profile.brandName, logoUrl: profile.logoDataUrl }}
        shifts={closedShifts.map((s) => ({
          id: s.id,
          closedAt: (s.closedAt ?? s.openedAt).toISOString(),
          branchName: s.branch.name,
          cashierName: s.cashier.name,
          shiftCode: s.shiftCode,
          net: transactions
            .filter((t) => t.shiftId === s.id)
            .reduce((a, t) => a + t.total, 0),
        }))}
      />

      {/* 1. Omset total */}
      <Card className="p-4">
        <SectionHeader index="1" title="Laporan Omset Total" />
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="Penjualan Kotor" value={formatRupiah(gross)} />
          <Stat label="Total Diskon" value={"-" + formatRupiah(discount)} />
          <Stat label="Penjualan Bersih" value={formatRupiah(net)} accent />
          <Stat label="Transaksi Valid" value={`${transactions.length} struk`} />
        </div>
      </Card>

      {/* 2. Omset per produk */}
      <Card className="overflow-hidden">
        <div className="p-4 pb-2">
          <SectionHeader index="2" title="Laporan Omset per Produk" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-y border-stone-200 bg-stone-50 text-left text-xs text-stone-500">
                <th className="px-4 py-2 font-medium">Produk</th>
                <th className="px-3 py-2 text-right font-medium">Qty Terjual</th>
                <th className="px-4 py-2 text-right font-medium">Total Omset</th>
              </tr>
            </thead>
            <tbody>
              {productRows.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-4 py-6 text-center text-stone-400">
                    Belum ada penjualan pada rentang ini.
                  </td>
                </tr>
              ) : (
                productRows.map((p, i) => (
                  <tr key={i} className="border-b border-stone-100 last:border-0">
                    <td className="max-w-[260px] truncate px-4 py-2">{p.name}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{p.qty}</td>
                    <td className="px-4 py-2 text-right font-semibold tabular-nums">
                      {formatRupiah(p.total)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* 3. Omset per pembayaran */}
      <Card className="p-4">
        <SectionHeader index="3" title="Laporan Omset per Cara Pembayaran" />
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Stat label="Cash" value={formatRupiah(cash)} />
          <Stat label="QRIS" value={formatRupiah(qris)} />
        </div>
      </Card>

      {/* 4. Pemakaian barang */}
      <Card className="overflow-hidden">
        <div className="p-4 pb-2">
          <SectionHeader index="4" title="Laporan Pemakaian Barang" />
          <p className="mt-1 text-xs text-stone-500">
            Total {totalUsage} unit digunakan di luar penjualan.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5 px-4 pb-2">
          {[...usageCategoryTotals.entries()].map(([cat, qty]) => (
            <span key={cat} className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs text-stone-600">
              {USAGE_LABEL[cat] ?? cat}: <b>{qty}</b>
            </span>
          ))}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-y border-stone-200 bg-stone-50 text-left text-xs text-stone-500">
                <th className="px-4 py-2 font-medium">Waktu</th>
                <th className="px-3 py-2 font-medium">Produk</th>
                <th className="px-3 py-2 text-right font-medium">Qty</th>
                <th className="px-3 py-2 font-medium">Kategori</th>
                <th className="px-4 py-2 font-medium">Catatan</th>
              </tr>
            </thead>
            <tbody>
              {usages.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-stone-400">
                    Tidak ada pemakaian barang.
                  </td>
                </tr>
              ) : (
                usages.slice(0, 100).map((u) => (
                  <tr key={u.id} className="border-b border-stone-100 last:border-0">
                    <td className="whitespace-nowrap px-4 py-2 text-xs text-stone-500">
                      {formatDateTime(u.createdAt)}
                    </td>
                    <td className="max-w-[220px] truncate px-3 py-2">{u.productName}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{u.qty}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-xs">
                      {USAGE_LABEL[u.category] ?? u.category}
                    </td>
                    <td className="max-w-[180px] truncate px-4 py-2 text-xs text-stone-500">
                      {u.note || "-"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* 5. Pembagian voucher */}
      <Card className="overflow-hidden">
        <div className="p-4 pb-2">
          <SectionHeader index="5" title="Laporan Pembagian Voucher" />
          <p className="mt-1 text-sm">
            Total voucher dibagikan: <b>{totalVouchers} lembar</b>
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-y border-stone-200 bg-stone-50 text-left text-xs text-stone-500">
                <th className="px-4 py-2 font-medium">Tutup Shift</th>
                <th className="px-3 py-2 font-medium">ID Shift</th>
                <th className="px-3 py-2 font-medium">Cabang</th>
                <th className="px-3 py-2 font-medium">Kasir</th>
                <th className="px-3 py-2 text-right font-medium">Voucher</th>
                <th className="px-4 py-2 font-medium">Catatan</th>
              </tr>
            </thead>
            <tbody>
              {closedShifts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-stone-400">
                    Belum ada shift ditutup pada rentang ini.
                  </td>
                </tr>
              ) : (
                closedShifts.map((s) => (
                  <tr key={s.id} className="border-b border-stone-100 last:border-0">
                    <td className="whitespace-nowrap px-4 py-2 text-xs text-stone-500">
                      {formatDateTime(s.closedAt)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 font-mono text-[10px] text-stone-500">
                      {s.shiftCode ?? "-"}
                    </td>
                    <td className="max-w-[160px] truncate px-3 py-2">{s.branch.name}</td>
                    <td className="max-w-[140px] truncate px-3 py-2">{s.cashier.name}</td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums">
                      {s.vouchersDistributed}
                    </td>
                    <td className="max-w-[180px] truncate px-4 py-2 text-xs text-stone-500">
                      {s.voucherNote || "-"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* 6. Stok opname */}
      <Card className="overflow-hidden">
        <div className="p-4 pb-2">
          <SectionHeader index="6" title="Laporan Stok Opname (Sisa Stok Akhir Shift)" />
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="Item Diperiksa" value={`${opnameRows.length}`} />
            <Stat label="Item Cocok" value={`${opnameMatchItems}`} />
            <Stat label="Item Selisih" value={`${opnameVarianceItems}`} />
            <Stat label="Total Selisih" value={`${opnameTotalVariance > 0 ? "+" : ""}${opnameTotalVariance} unit`} />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-y border-stone-200 bg-stone-50 text-left text-xs text-stone-500">
                <th className="px-4 py-2 font-medium">Tutup Shift</th>
                <th className="px-3 py-2 font-medium">Cabang / Kasir</th>
                <th className="px-3 py-2 font-medium">Produk</th>
                <th className="px-3 py-2 text-right font-medium">Masuk</th>
                <th className="px-3 py-2 text-right font-medium">Sistem</th>
                <th className="px-3 py-2 text-right font-medium">Fisik</th>
                <th className="px-3 py-2 text-right font-medium">Selisih</th>
                <th className="px-3 py-2 font-medium">Verifikasi</th>
                <th className="px-4 py-2 font-medium">Catatan</th>
              </tr>
            </thead>
            <tbody>
              {opnameRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-6 text-center text-stone-400">
                    Belum ada stok opname pada rentang ini.
                  </td>
                </tr>
              ) : (
                opnameRows.slice(0, 200).map((r) => (
                  <tr key={r.id} className="border-b border-stone-100 last:border-0">
                    <td className="whitespace-nowrap px-4 py-2 text-xs text-stone-500">
                      {formatDateTime(r.shiftClosed)}
                    </td>
                    <td className="max-w-[160px] truncate px-3 py-2 text-xs">
                      {r.branchName} / {r.cashierName}
                    </td>
                    <td className="max-w-[200px] truncate px-3 py-2">{r.productName}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{r.transferredIn}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{r.systemStock}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{r.physicalStock}</td>
                    <td
                      className={`px-3 py-2 text-right font-semibold tabular-nums ${
                        r.variance === 0
                          ? "text-emerald-700"
                          : r.variance > 0
                            ? "text-amber-700"
                            : "text-rose-700"
                      }`}
                    >
                      {r.variance === 0 ? "0" : r.variance > 0 ? `+${r.variance}` : r.variance}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-xs">
                      {r.variance === 0 ? (
                        <span className="font-medium text-emerald-700">Balance</span>
                      ) : r.opnameStatus === "VERIFIED" ? (
                        <span className="font-medium text-emerald-700">Terverifikasi Teddy</span>
                      ) : (
                        <span className="font-medium text-amber-700">Menunggu Teddy</span>
                      )}
                    </td>
                    <td className="max-w-[160px] truncate px-4 py-2 text-xs text-stone-500">
                      {r.note || "-"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <p className="pb-2 text-center text-xs text-stone-400">
        <BarChart3 className="mr-1 inline h-3.5 w-3.5" />
        Rentang {from} s/d {to} &middot; {isAdmin ? "Semua cabang sesuai filter" : `Cabang ${lockedBranch?.name ?? "-"}`}
      </p>
    </div>
  );
}

function SectionHeader({ index, title }: { index: string; title: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-600 text-[10px] font-bold text-white">
        {index}
      </span>
      <p className="text-sm font-semibold text-stone-900">{title}</p>
    </div>
  );
}

function Stat({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="rounded-xl bg-stone-50 px-3 py-2">
      <p className="text-[10px] uppercase tracking-wide text-stone-500">{label}</p>
      <p className={`text-sm font-bold ${accent ? "text-brand-700" : "text-stone-900"}`}>{value}</p>
    </div>
  );
}
