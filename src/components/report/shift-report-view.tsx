"use client";

import type { ShiftSummary } from "@/lib/shift-summary";
import { compactRupiah, formatRupiah, formatSignedRupiah, safeInt } from "@/lib/safe-number";
import { formatDateTime } from "@/lib/format";
import { USAGE_LABEL } from "@/lib/constants";

export type ReportPart = 1 | 2 | 3 | 4 | "ALL";

type Props = {
  summary: ShiftSummary;
  mode: "FINAL" | "INTERIM" | "CONSOLIDATED";
  printedAt?: Date | string;
  brand?: { name: string; logoUrl: string | null };
  part?: ReportPart;
};

const PART_TITLE: Record<number, string> = {
  1: "Bagian 1 - Keuangan & Rekonsiliasi Kas",
  2: "Bagian 2 - Grafik & Sales per Produk",
  3: "Bagian 3 - Pergerakan Stok & Stok Opname",
  4: "Bagian 4 - Detail Produk Terjual by Cara Pembayaran",
};

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div className="mt-4 flex items-center gap-2 border-b border-stone-200 pb-1">
      <span className="h-3 w-1 rounded-full bg-brand-600" />
      <p className="text-[12px] font-bold uppercase tracking-wide text-stone-700">{children}</p>
    </div>
  );
}

function MoneyRow({
  label,
  value,
  strong = false,
  tone = "default",
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  strong?: boolean;
  tone?: "default" | "positive" | "negative" | "muted";
}) {
  const toneClass =
    tone === "positive"
      ? "text-emerald-700"
      : tone === "negative"
        ? "text-rose-700"
        : tone === "muted"
          ? "text-stone-500"
          : "text-stone-900";
  return (
    <div className="flex items-baseline justify-between gap-3 py-[3px] text-[11px]">
      <span className={strong ? "font-semibold text-stone-800" : "text-stone-600"}>{label}</span>
      <span
        className={`shrink-0 text-right tabular-nums ${strong ? "font-bold" : "font-medium"} ${toneClass}`}
      >
        {value}
      </span>
    </div>
  );
}

function TotalCell({
  label,
  value,
  tone = "default",
  className,
}: {
  label: string;
  value: React.ReactNode;
  tone?: "default" | "green" | "rose" | "amber";
  className?: string;
}) {
  const toneClass =
    tone === "green"
      ? "text-emerald-700"
      : tone === "rose"
        ? "text-rose-700"
        : tone === "amber"
          ? "text-amber-700"
          : "text-stone-900";
  return (
    <div className={className}>
      <p className="text-[8px] uppercase leading-tight text-stone-500">{label}</p>
      <p className={`text-[11px] font-bold tabular-nums ${toneClass}`}>{value}</p>
    </div>
  );
}

function HourlyChart({ summary }: { summary: ShiftSummary }) {
  const hours = summary.hourly;
  const chartHours = [
    ...new Set([8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, ...hours.map((h) => h.hour)]),
  ].sort((a, b) => a - b);
  const totalByHour = new Map(hours.map((h) => [h.hour, h.total]));
  const max = Math.max(1, ...chartHours.map((h) => safeInt(totalByHour.get(h))));

  return (
    <div className="mt-2 rounded-xl border border-stone-200 p-3">
      <div className="flex h-28 items-end gap-1">
        {chartHours.map((hour) => {
          const total = safeInt(totalByHour.get(hour));
          const heightPct = max > 0 ? Math.max(total > 0 ? 4 : 0, (total / max) * 100) : 0;
          const isPeak = summary.peakHour === hour && total > 0;
          return (
            <div key={hour} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1">
              <span className="text-[8px] font-medium text-stone-500">{compactRupiah(total)}</span>
              <div
                className={`w-full rounded-t ${isPeak ? "bg-brand-600" : total > 0 ? "bg-brand-300" : "bg-stone-200"}`}
                style={{ height: `${heightPct}%`, minHeight: total > 0 ? 3 : 1 }}
              />
              <span className={`text-[8px] ${isPeak ? "font-bold text-brand-700" : "text-stone-400"}`}>
                {String(hour).padStart(2, "0")}
              </span>
            </div>
          );
        })}
      </div>
      <p className="mt-1 text-right text-[9px] text-stone-400">
        Jam puncak:{" "}
        {summary.peakHour === null ? "-" : `${String(summary.peakHour).padStart(2, "0")}:00`}
      </p>
    </div>
  );
}

export function ShiftReportView({ summary, mode, printedAt, brand, part = "ALL" }: Props) {
  const { totals, shift, branch, cashier } = summary;
  const final = mode === "FINAL";
  const consolidated = mode === "CONSOLIDATED";
  const show = (n: 1 | 2 | 3 | 4) => part === "ALL" || part === n;
  const partTitle = typeof part === "number" ? PART_TITLE[part] : null;

  const opnameRows = summary.opnameRows;
  const totalSystem = opnameRows.reduce((a, r) => a + safeInt(r.systemStock), 0);
  const totalPhysical = opnameRows.reduce((a, r) => a + safeInt(r.physicalStock), 0);
  const totalVariance = opnameRows.reduce((a, r) => a + safeInt(r.variance), 0);
  const totalInitial = opnameRows.reduce((a, r) => a + safeInt(r.initialStock), 0);
  const totalUsage = opnameRows.reduce((a, r) => a + safeInt(r.usageQty), 0);
  const totalSold = opnameRows.reduce((a, r) => a + safeInt(r.soldQty), 0);
  const varianceItems = opnameRows.filter((r) => safeInt(r.variance) !== 0).length;
  const opnameNotes = [
    ...new Set(
      opnameRows
        .filter((r) => safeInt(r.variance) !== 0)
        .map((r) => (r.note ?? "").trim())
        .filter(Boolean)
    ),
  ];
  const totalIn = summary.productRows.reduce((a, r) => a + safeInt(r.transferredIn), 0);
  const totalSoldUnits = summary.soldProducts.reduce((a, r) => a + safeInt(r.qty), 0);
  const totalSoldValue = summary.soldProducts.reduce((a, r) => a + safeInt(r.total), 0);
  const usageCategories = Object.entries(summary.usageByCategory).filter(([, v]) => safeInt(v) > 0);
  const transferProducts = summary.productRows.filter((r) => r.transferredIn > 0);
  const reconciled = final || consolidated;

  const categoryMap = new Map<string, { qty: number; total: number }>();
  for (const row of summary.productRows) {
    const qty = safeInt(row.soldQty);
    const total = safeInt(row.soldTotal);
    if (qty <= 0 && total <= 0) continue;
    const key = row.category && row.category !== "-" ? row.category : "Lainnya";
    const prev = categoryMap.get(key) ?? { qty: 0, total: 0 };
    prev.qty += qty;
    prev.total += total;
    categoryMap.set(key, prev);
  }
  const categoryRows = [...categoryMap.entries()].sort((a, b) => b[1].qty - a[1].qty);
  const categoryQtyTotal = categoryRows.reduce((acc, [, value]) => acc + value.qty, 0);
  const categoryNominalTotal = categoryRows.reduce((acc, [, value]) => acc + value.total, 0);

  return (
    <div
      className="bg-white p-5 text-stone-900"
      style={{ width: 760, fontFamily: "ui-sans-serif, system-ui, sans-serif" }}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b-2 border-stone-800 pb-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {brand?.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={brand.logoUrl}
              alt={brand.name}
              className="h-10 w-10 shrink-0 rounded-lg border border-stone-200 bg-white object-contain p-0.5"
            />
          ) : null}
          <div className="min-w-0">
            <p className="truncate text-[17px] font-extrabold tracking-tight">
              {brand?.name?.toUpperCase() ?? "MALANG STRUDEL BAKEHOUSE"}
            </p>
            <p className="text-[11px] text-stone-500">
              Laporan{" "}
              {final ? "Tutup Shift" : consolidated ? "Rekapitulasi" : "Sementara Shift Aktif"}
            </p>
            {partTitle ? <p className="text-[10px] font-semibold text-brand-700">{partTitle}</p> : null}
          </div>
        </div>
        <div className="shrink-0 text-right">
          <span
            className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${
              final
                ? "bg-stone-800 text-white"
                : consolidated
                  ? "bg-brand-100 text-brand-800"
                  : "border border-amber-300 bg-amber-100 text-amber-800"
            }`}
          >
            {final ? "Shift Ditutup" : consolidated ? "Rekap Laporan" : "Shift Masih Aktif"}
          </span>
          <p className="mt-1 text-[10px] text-stone-500">
            Cetak: {formatDateTime(printedAt ?? new Date())} WIB
          </p>
        </div>
      </div>

      <div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-0.5 text-[11px]">
        <MoneyRow label="Cabang" value={branch.name} />
        <MoneyRow label="Kasir" value={cashier.name} />
        <MoneyRow label="ID Shift" value={shift.shiftCode} />
        <MoneyRow label="Buka Shift" value={formatDateTime(shift.openedAt)} />
        <MoneyRow label="Tutup Shift" value={shift.closedAt ? formatDateTime(shift.closedAt) : "-"} />
      </div>

      {show(1) ? (
        <>
          <SectionTitle>Ringkasan Keuangan & Rekonsiliasi Kas</SectionTitle>
          <div className="grid grid-cols-2 gap-x-8">
            <div>
              <MoneyRow label="Modal Awal Kasir (Sistem)" value={formatRupiah(shift.openingCash)} />
              <MoneyRow label="Penjualan Kotor (Gross)" value={formatRupiah(totals.gross)} />
              <MoneyRow label="Total Diskon / Promo" value={"-" + formatRupiah(totals.discount)} />
              <MoneyRow label="Penjualan Bersih (Net)" value={formatRupiah(totals.net)} strong />
              <MoneyRow label="Transaksi Valid" value={`${totals.txCount} struk`} />
              <MoneyRow label="Item Terjual" value={`${totals.itemCount} pcs`} />
            </div>
            <div>
              <MoneyRow label="Cash (Sistem)" value={formatRupiah(totals.cashSales)} />
              <MoneyRow label="QRIS" value={formatRupiah(totals.qrisSales)} />
              <MoneyRow label="Expected Cash" value={formatRupiah(totals.expectedCash)} strong />
              <MoneyRow label="Uang Fisik Modal" value={formatRupiah(shift.actualModalCash)} />
              <MoneyRow label="Uang Fisik Sales Tunai" value={formatRupiah(shift.actualCashSales)} />
              <MoneyRow label="Total Uang Fisik" value={formatRupiah(totals.actualCash)} strong />
            </div>
          </div>

          <div className="mt-2 rounded-xl border border-stone-200 bg-stone-50 p-3">
            <div className="grid grid-cols-3 gap-3">
              <div>
                <p className="text-[9px] uppercase tracking-wide text-stone-500">Selisih Kas</p>
                <p
                  className={`text-[15px] font-extrabold tabular-nums ${
                    totals.variance === 0
                      ? "text-emerald-700"
                      : totals.variance > 0
                        ? "text-amber-700"
                        : "text-rose-700"
                  }`}
                >
                  {reconciled ? formatSignedRupiah(totals.variance) : "-"}
                </p>
              </div>
              <div>
                <p className="text-[9px] uppercase tracking-wide text-stone-500">Selisih Modal</p>
                <p className="text-[12px] font-semibold tabular-nums">
                  {reconciled ? formatSignedRupiah(totals.varianceModal) : "-"}
                </p>
              </div>
              <div>
                <p className="text-[9px] uppercase tracking-wide text-stone-500">Selisih Sales Tunai</p>
                <p className="text-[12px] font-semibold tabular-nums">
                  {reconciled ? formatSignedRupiah(totals.varianceSales) : "-"}
                </p>
              </div>
            </div>
            <div className="mt-2 flex items-center justify-between gap-2 border-t border-stone-200 pt-2 text-[11px]">
              <span className="text-stone-600">
                Voucher Dibagikan: <b>{safeInt(shift.vouchersDistributed)} Lembar</b>
                {shift.voucherNote ? ` \u00b7 ${shift.voucherNote}` : ""}
              </span>
            </div>
          </div>
        </>
      ) : null}

      {show(2) ? (
        <>
          <SectionTitle>Grafik Penjualan per Jam</SectionTitle>
          <HourlyChart summary={summary} />

          <SectionTitle>Detail Sales per Produk</SectionTitle>
          <table className="mt-1 w-full text-[10.5px]">
            <thead>
              <tr className="border-b border-stone-200 text-left text-stone-500">
                <th className="py-1 font-medium">Produk</th>
                <th className="w-16 py-1 text-right font-medium">Qty</th>
                <th className="w-28 py-1 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody>
              {summary.soldProducts.length === 0 ? (
                <tr>
                  <td colSpan={3} className="py-3 text-center text-stone-400">
                    Tidak ada penjualan pada shift ini.
                  </td>
                </tr>
              ) : (
                summary.soldProducts.map((p) => (
                  <tr key={p.productId} className="border-b border-stone-100">
                    <td className="max-w-[380px] truncate py-1 pr-2">{p.productName}</td>
                    <td className="py-1 text-right tabular-nums">{safeInt(p.qty)}</td>
                    <td className="py-1 text-right tabular-nums">{formatRupiah(p.total)}</td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr className="border-t border-stone-300 font-bold">
                <td className="py-1">Total Keseluruhan</td>
                <td className="py-1 text-right tabular-nums">{totalSoldUnits} Unit</td>
                <td className="py-1 text-right tabular-nums">{formatRupiah(totalSoldValue)}</td>
              </tr>
            </tfoot>
          </table>

          <SectionTitle>Rincian Sales per Kategori</SectionTitle>
          <table className="mt-1 w-full text-[10.5px]">
            <thead>
              <tr className="border-b border-stone-200 text-left text-stone-500">
                <th className="py-1 font-medium">Kategori</th>
                <th className="w-16 py-1 text-right font-medium">Qty</th>
                <th className="w-28 py-1 text-right font-medium">Nominal</th>
              </tr>
            </thead>
            <tbody>
              {categoryRows.length === 0 ? (
                <tr>
                  <td colSpan={3} className="py-3 text-center text-stone-400">
                    Tidak ada penjualan pada shift ini.
                  </td>
                </tr>
              ) : (
                categoryRows.map(([category, value]) => (
                  <tr key={category} className="border-b border-stone-100">
                    <td className="max-w-[380px] truncate py-1 pr-2">{category}</td>
                    <td className="py-1 text-right tabular-nums">{value.qty}</td>
                    <td className="py-1 text-right tabular-nums">{formatRupiah(value.total)}</td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr className="border-t border-stone-300 font-bold">
                <td className="py-1">Total</td>
                <td className="py-1 text-right tabular-nums">{categoryQtyTotal} Unit</td>
                <td className="py-1 text-right tabular-nums">{formatRupiah(categoryNominalTotal)}</td>
              </tr>
            </tfoot>
          </table>
        </>
      ) : null}

      {show(3) ? (
        <>
          <SectionTitle>Pergerakan Stok (Awal 0 + Transfer Masuk) & Pemakaian</SectionTitle>
          <div className="mt-1 grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-stone-200 p-2.5">
              <p className="text-[10px] font-bold text-stone-700">Pasokan Stok Shift</p>
              <div className="mt-1 flex items-center justify-between rounded-lg bg-stone-50 px-2 py-1.5 text-[11px]">
                <span>
                  Awal <b>0</b> + Masuk <b>+{totalIn}</b>
                </span>
                <span className="font-bold">= {totalIn} Unit</span>
              </div>
              <div className="mt-1 max-h-44 space-y-0.5 overflow-hidden text-[10px]">
                {transferProducts.length === 0 ? (
                  <p className="py-2 text-center text-stone-400">Tidak ada transfer masuk.</p>
                ) : (
                  transferProducts.map((r) => (
                    <div key={r.productId} className="flex justify-between gap-2">
                      <span className="truncate">{r.productName}</span>
                      <span className="shrink-0 tabular-nums text-emerald-700">+{r.transferredIn}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-xl border border-stone-200 p-2.5">
              <p className="text-[10px] font-bold text-stone-700">Pemakaian Barang</p>
              <div className="mt-1 max-h-44 space-y-0.5 overflow-hidden text-[10px]">
                {summary.usageRows.length === 0 ? (
                  <p className="py-2 text-center text-stone-400">Tidak ada pemakaian barang.</p>
                ) : (
                  summary.usageRows.map((u) => (
                    <div key={u.id} className="flex justify-between gap-2">
                      <span className="min-w-0 truncate">
                        {u.productName}
                        <span className="text-stone-400"> ({USAGE_LABEL[u.category] ?? u.category})</span>
                      </span>
                      <span className="shrink-0 tabular-nums text-rose-700">-{u.qty}</span>
                    </div>
                  ))
                )}
              </div>
              <div className="mt-1 border-t border-stone-200 pt-1 text-[10px]">
                {usageCategories.map(([cat, qty]) => (
                  <div key={cat} className="flex justify-between">
                    <span className="text-stone-500">{USAGE_LABEL[cat] ?? cat}</span>
                    <span className="tabular-nums">{qty} Unit</span>
                  </div>
                ))}
                <div className="mt-0.5 flex justify-between font-bold">
                  <span>Total</span>
                  <span className="tabular-nums">{summary.totals.usageQty} Unit</span>
                </div>
              </div>
            </div>
          </div>

          <SectionTitle>
            {reconciled ? "Hasil Konfirmasi Sisa Stok & Stok Opname" : "Sisa Stok Sistem Terkini"}
          </SectionTitle>
          <table className="mt-1 w-full text-[9.5px]">
            <thead>
              <tr className="border-b border-stone-200 text-left text-stone-500">
                <th className="py-1 font-medium">Produk</th>
                <th className="w-10 py-1 text-right font-medium">Awal</th>
                <th className="w-10 py-1 text-right font-medium">Masuk</th>
                <th className="w-10 py-1 text-right font-medium">Pakai</th>
                <th className="w-10 py-1 text-right font-medium">Sales</th>
                <th className="w-10 py-1 text-right font-medium">Sistem</th>
                {reconciled ? <th className="w-10 py-1 text-right font-medium">Fisik</th> : null}
                {reconciled ? <th className="w-12 py-1 text-right font-medium">Selisih</th> : null}
              </tr>
            </thead>
            <tbody>
              {opnameRows.map((r) => {
                const variance = safeInt(r.variance);
                return (
                  <tr key={r.productId} className="border-b border-stone-100">
                    <td className="max-w-[300px] truncate py-1 pr-2">{r.productName}</td>
                    <td className="py-1 text-right tabular-nums">{safeInt(r.initialStock)}</td>
                    <td className="py-1 text-right tabular-nums">{r.transferredIn}</td>
                    <td className="py-1 text-right tabular-nums">{r.usageQty}</td>
                    <td className="py-1 text-right tabular-nums">{r.soldQty}</td>
                    <td className="py-1 text-right font-semibold tabular-nums">{r.systemStock}</td>
                    {reconciled ? (
                      <td className="py-1 text-right tabular-nums">{safeInt(r.physicalStock)}</td>
                    ) : null}
                    {reconciled ? (
                      <td
                        className={`py-1 text-right font-bold tabular-nums ${
                          variance === 0
                            ? "text-emerald-700"
                            : variance > 0
                              ? "text-amber-700"
                              : "text-rose-700"
                        }`}
                      >
                        {variance === 0 ? "0" : variance > 0 ? `+${variance}` : variance}
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>

          {reconciled ? (
            <div className="mt-2 grid grid-cols-7 gap-1 rounded-xl border border-stone-200 bg-stone-50 p-2.5 text-center">
              <TotalCell label="Stok Awal" value={totalInitial} />
              <TotalCell label="Total Transfer Masuk" value={totalIn} />
              <TotalCell label="Total Pemakaian" value={totalUsage} />
              <TotalCell label="Total Sales" value={totalSold} />
              <TotalCell label="Sisa Sistem" value={totalSystem} />
              <TotalCell label="Sisa Fisik" value={totalPhysical} />
              <TotalCell
                label="Total Selisih"
                value={totalVariance > 0 ? `+${totalVariance}` : totalVariance}
                tone={totalVariance === 0 ? "green" : "rose"}
              />
              <div className="col-span-7 border-t border-stone-200 pt-1.5">
                <span
                  className={`inline-flex rounded-full px-3 py-1 text-[10px] font-bold ${
                    varianceItems === 0
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-rose-100 text-rose-800"
                  }`}
                >
                  {varianceItems === 0 ? "SESUAI (0 SELISIH)" : `ADA SELISIH (${varianceItems} ITEM)`}
                </span>
                <span className="ml-2 text-[10px] text-stone-500">
                  Keterangan:{" "}
                  <b className={varianceItems === 0 ? "text-emerald-700" : "text-amber-700"}>
                    {varianceItems === 0
                      ? "Balance"
                      : opnameNotes.length > 0
                        ? opnameNotes.join(" \u00b7 ")
                        : "Ada selisih tanpa keterangan"}
                  </b>
                </span>
              </div>
              <div className="col-span-7 text-[10px] text-stone-500">
                Status Verifikasi:{" "}
                <b
                  className={
                    varianceItems === 0
                      ? "text-emerald-700"
                      : shift.opnameStatus === "VERIFIED"
                        ? "text-emerald-700"
                        : "text-amber-700"
                  }
                >
                  {varianceItems === 0
                    ? "Balance (tanpa selisih)"
                    : shift.opnameStatus === "VERIFIED"
                      ? "Terverifikasi oleh Teddy"
                      : shift.opnameStatus === "MIXED"
                        ? "Sebagian Terverifikasi Teddy"
                        : "Menunggu Verifikasi Teddy"}
                </b>
                {shift.opnameAdminNote ? ` \u00b7 ${shift.opnameAdminNote}` : ""}
              </div>
            </div>
          ) : (
            <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[10px] font-semibold text-amber-800">
              Status Stok Opname: Shift Berjalan (Belum Tutup Shift)
            </div>
          )}
        </>
      ) : null}

      {show(4) ? (
        <>
          <SectionTitle>Detail Produk Terjual by Cara Pembayaran</SectionTitle>
          {summary.salesByPayment.length === 0 ? (
            <p className="py-3 text-center text-[11px] text-stone-400">
              Belum ada penjualan pada shift ini.
            </p>
          ) : (
            summary.salesByPayment.map((group) => {
              const groupQty = group.items.reduce((a, i) => a + i.qty, 0);
              return (
                <div key={group.method} className="mt-2 rounded-xl border border-stone-200 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-bold text-stone-700">
                      Pembayaran{" "}
                      {group.method === "CASH"
                        ? "TUNAI / CASH"
                        : group.method === "QRIS"
                          ? "QRIS"
                          : group.method}
                    </p>
                    <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[9px] font-semibold text-stone-600">
                      {group.txCount} transaksi
                    </span>
                  </div>
                  <table className="mt-1 w-full text-[9.5px]">
                    <thead>
                      <tr className="border-b border-stone-200 text-left text-stone-500">
                        <th className="py-0.5 font-medium">Produk &amp; SKU</th>
                        <th className="w-10 py-0.5 text-right font-medium">Qty</th>
                        <th className="w-20 py-0.5 text-right font-medium">Bruto</th>
                        <th className="w-16 py-0.5 text-right font-medium">Diskon</th>
                        <th className="w-20 py-0.5 text-right font-medium">Netto</th>
                      </tr>
                    </thead>
                    <tbody>
                      {group.items.map((item) => (
                        <tr key={item.productId} className="border-b border-stone-100">
                          <td className="max-w-[300px] truncate py-0.5 pr-2">
                            {item.productName}{" "}
                            <span className="text-stone-400">
                              #{item.productId.slice(0, 6).toUpperCase()}
                            </span>
                          </td>
                          <td className="py-0.5 text-right tabular-nums">{item.qty}</td>
                          <td className="py-0.5 text-right tabular-nums">{formatRupiah(item.gross)}</td>
                          <td className="py-0.5 text-right tabular-nums">
                            {formatRupiah(item.discount)}
                          </td>
                          <td className="py-0.5 text-right font-semibold tabular-nums">
                            {formatRupiah(item.net)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-stone-300 font-bold">
                        <td className="py-0.5">Subtotal {group.method}</td>
                        <td className="py-0.5 text-right tabular-nums">{groupQty}</td>
                        <td className="py-0.5 text-right tabular-nums">
                          {formatRupiah(group.subtotalGross)}
                        </td>
                        <td className="py-0.5 text-right tabular-nums">
                          {formatRupiah(group.subtotalDiscount)}
                        </td>
                        <td className="py-0.5 text-right tabular-nums">
                          {formatRupiah(group.subtotalNet)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              );
            })
          )}
          <div className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-stone-800 px-3 py-2 text-white">
            <p className="text-[11px] font-bold uppercase">Grand Total Semua Cara Pembayaran</p>
            <p className="text-[12px] font-extrabold tabular-nums">
              {formatRupiah(summary.salesByPayment.reduce((a, g) => a + g.subtotalNet, 0))}
            </p>
          </div>
        </>
      ) : null}

      <div className="mt-4 flex items-center justify-between border-t border-stone-200 pt-2 text-[9px] text-stone-400">
        <span>{brand?.name ?? "Malang Strudel Bakehouse"} - POS</span>
        <span>
          {final ? "Laporan Tutup Shift" : consolidated ? "Laporan Rekapitulasi" : "Laporan Sementara"}
          {partTitle ? ` \u00b7 ${partTitle}` : ""} &middot; {formatDateTime(printedAt ?? new Date())} WIB
        </span>
      </div>
    </div>
  );
}
