import * as XLSX from "xlsx";
import { getSessionUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";import { ROLE } from "@/lib/constants";
import { endOfWibDay, startOfWibDay, todayWibKey } from "@/lib/format";

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user || user.role !== ROLE.SUPER_ADMIN) {
    return new Response("Forbidden", { status: 403 });
  }

  const url = new URL(request.url);
  const from = url.searchParams.get("from") || todayWibKey();
  const to = url.searchParams.get("to") || todayWibKey();
  const branchId = url.searchParams.get("branchId") || "";
  const shiftId = url.searchParams.get("shiftId") || "";

  const activeBranches = await prisma.branch.findMany({
    where: { isActive: true },
    select: { id: true },
  });
  const activeIds = activeBranches.map((b) => b.id);
  const scopedIds = branchId && activeIds.includes(branchId) ? [branchId] : activeIds;

  const dateWhere = { gte: startOfWibDay(from), lte: endOfWibDay(to) };
  const branchWhere = { branchId: { in: scopedIds } };
  const shiftWhere = shiftId ? { shiftId } : {};

  const [transactions, usages, shifts] = await Promise.all([
    prisma.transaction.findMany({
      where: { status: { not: "VOIDED" }, createdAt: dateWhere, ...branchWhere, ...shiftWhere },
      include: { items: true, branch: true, cashier: true, shift: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.stockUsage.findMany({
      where: { createdAt: dateWhere, ...branchWhere, ...shiftWhere },
      include: { user: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.shift.findMany({
      where: shiftId
        ? { id: shiftId, ...branchWhere }
        : { status: "CLOSED", closedAt: dateWhere, ...branchWhere },
      include: { branch: true, cashier: true, opnames: true },
      orderBy: { closedAt: "asc" },
    }),
  ]);

  const perShiftSales = new Map<string, { gross: number; discount: number; net: number; cash: number; qris: number; count: number }>();
  for (const tx of transactions) {
    const prev = perShiftSales.get(tx.shiftId) ?? { gross: 0, discount: 0, net: 0, cash: 0, qris: 0, count: 0 };
    prev.gross += tx.subtotal;
    prev.discount += tx.discountTotal;
    prev.net += tx.total;
    if (tx.paymentMethod === "CASH") prev.cash += tx.total;
    else prev.qris += tx.total;
    prev.count += 1;
    perShiftSales.set(tx.shiftId, prev);
  }

  const summaryRows = shifts.map((s) => {
    const sales = perShiftSales.get(s.id) ?? { gross: 0, discount: 0, net: 0, cash: 0, qris: 0, count: 0 };
    const actualModal = s.actualModalCash ?? 0;
    const actualSales = s.actualCashSales ?? 0;
    const expected = s.openingCash + sales.cash;
    return {
      Tanggal: s.closedAt,
      Cabang: s.branch.name,
      Kasir: s.cashier.name,
      "ID Shift": s.shiftCode ?? "",
      "Jam Buka": s.openedAt,
      "Jam Tutup": s.closedAt,
      "Modal Awal": s.openingCash,
      "Penjualan Kotor": sales.gross,
      Diskon: sales.discount,
      "Penjualan Bersih": sales.net,
      Cash: sales.cash,
      QRIS: sales.qris,
      "Jumlah Transaksi": sales.count,
      "Expected Cash": expected,
      "Uang Fisik Modal": actualModal,
      "Uang Fisik Sales Tunai": actualSales,
      "Total Uang Fisik": actualModal + actualSales,
      "Selisih Kas": actualModal + actualSales - expected,
      "Voucher Dibagikan": s.vouchersDistributed,
      "Catatan Voucher": s.voucherNote ?? "",
    };
  });

  const productMap = new Map<string, { name: string; qty: number; total: number }>();
  for (const tx of transactions) {
    for (const item of tx.items) {
      const prev = productMap.get(item.productId) ?? { name: item.productName, qty: 0, total: 0 };
      prev.qty += item.qty;
      prev.total += item.subtotal;
      productMap.set(item.productId, prev);
    }
  }
  const productRows = [...productMap.values()].map((p) => ({
    Produk: p.name,
    "Qty Terjual": p.qty,
    "Total Omset": p.total,
  }));

  const txRows = transactions.map((tx) => ({
    "No. Struk": tx.invoiceNo,
    Tanggal: tx.createdAt,
    Cabang: tx.branch.name,
    Kasir: tx.cashier.name,
    "ID Shift": tx.shift.shiftCode ?? "",
    Status: tx.status,
    Pembayaran: tx.paymentMethod,
    Subtotal: tx.subtotal,
    Diskon: tx.discountTotal,
    Total: tx.total,
    "No. WhatsApp": tx.customerWhatsapp ?? "",
    "Ref QRIS": tx.qrisRef ?? "",
  }));

  const opnameRows = shifts.flatMap((s) =>
    s.opnames.map((o) => ({
      "Tutup Shift": s.closedAt,
      Cabang: s.branch.name,
      Kasir: s.cashier.name,
      Produk: o.productName,
      "Awal + Masuk": o.transferredIn,
      "Stok Sistem": o.systemStock,
      "Stok Fisik": o.physicalStock,
      "Selisih": o.variance,
      "Status Opname": o.variance === 0 ? "Balance" : "Ada Selisih",
      "Status Verifikasi":
        s.opnameStatus === "VERIFIED"
          ? "Terverifikasi oleh Teddy"
          : s.opnameStatus === "BALANCE"
            ? "Balance"
            : "Menunggu Verifikasi Teddy",
      "Catatan Admin": s.opnameAdminNote ?? "",
      Catatan: o.note ?? "",
    }))
  );

  const voucherRows = shifts.map((s) => ({
    "Tutup Shift": s.closedAt,
    Cabang: s.branch.name,
    Kasir: s.cashier.name,
    "Voucher Dibagikan": s.vouchersDistributed,
    "Catatan / Jenis": s.voucherNote ?? "",
  }));

  const usageRows = usages.map((u) => ({
    Tanggal: u.createdAt,
    Cabang: u.branchId,
    Produk: u.productName,
    Qty: u.qty,
    Kategori: u.category,
    Catatan: u.note ?? "",
    User: u.user.name,
  }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(summaryRows, {
      header: [
        "Tanggal",
        "Cabang",
        "Kasir",
        "ID Shift",
        "Jam Buka",
        "Jam Tutup",
        "Modal Awal",
        "Penjualan Kotor",
        "Diskon",
        "Penjualan Bersih",
        "Cash",
        "QRIS",
        "Jumlah Transaksi",
        "Expected Cash",
        "Uang Fisik Modal",
        "Uang Fisik Sales Tunai",
        "Total Uang Fisik",
        "Selisih Kas",
        "Voucher Dibagikan",
        "Catatan Voucher",
      ],
    }),
    "Ringkasan Shift"
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(productRows, { header: ["Produk", "Qty Terjual", "Total Omset"] }),
    "Sales Per Produk"
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(txRows, {
      header: [
        "No. Struk",
        "Tanggal",
        "Cabang",
        "Kasir",
        "ID Shift",
        "Status",
        "Pembayaran",
        "Subtotal",
        "Diskon",
        "Total",
        "No. WhatsApp",
        "Ref QRIS",
      ],
    }),
    "Detail Transaksi"
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(usageRows, {
      header: ["Tanggal", "Cabang", "Produk", "Qty", "Kategori", "Catatan", "User"],
    }),
    "Pemakaian Barang"
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(opnameRows, {
      header: [
        "Tutup Shift",
        "Cabang",
        "Kasir",
        "Produk",
        "Awal + Masuk",
        "Stok Sistem",
        "Stok Fisik",
        "Selisih",
        "Status Opname",
        "Status Verifikasi",
        "Catatan Admin",
        "Catatan",
      ],
    }),
    "Stok & Opname"
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(voucherRows, {
      header: ["Tutup Shift", "Cabang", "Kasir", "Voucher Dibagikan", "Catatan / Jenis"],
    }),
    "Pembagian Voucher"
  );

  const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;

  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="laporan-pos-${from}-sd-${to}.xlsx"`,
    },
  });
}
