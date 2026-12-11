import "server-only";
import { prisma } from "./prisma";
import { safeInt, safeNumber } from "./safe-number";
import { wibHour } from "./format";
import { groupSalesByPayment, type PaymentGroup } from "./report-payments";

const VALID_TX_STATUSES = ["COMPLETED", "EDITED", "EDIT_PENDING", "VOID_PENDING"];

export type ProductMovementRow = {
  productId: string;
  productName: string;
  category: string;
  price: number;
  initialStock: number;
  transferredIn: number;
  soldQty: number;
  soldTotal: number;
  usageQty: number;
  systemStock: number;
};

export type ShiftSummary = {
  shift: {
    id: string;
    shiftCode: string;
    status: string;
    openedAt: Date;
    closedAt: Date | null;
    openingCash: number;
    actualModalCash: number | null;
    actualCashSales: number | null;
    vouchersDistributed: number;
    voucherNote: string | null;
    opnameStatus: string;
    opnameAdminNote: string | null;
    opnameVerifiedAt: Date | null;
    telegramStatus: string | null;
  };
  branch: { id: string; name: string; address: string | null; phone: string | null };
  cashier: { id: string; name: string; username: string };
  totals: {
    gross: number;
    discount: number;
    net: number;
    cashSales: number;
    qrisSales: number;
    expectedCash: number;
    actualCash: number;
    variance: number;
    varianceModal: number;
    varianceSales: number;
    txCount: number;
    itemCount: number;
    transferQty: number;
    usageQty: number;
  };
  productRows: ProductMovementRow[];
  soldProducts: { productId: string; productName: string; qty: number; total: number }[];
  salesByPayment: PaymentGroup[];
  usageRows: {
    id: string;
    productName: string;
    qty: number;
    category: string;
    note: string | null;
    createdAt: Date;
  }[];
  usageByCategory: Record<string, number>;
  hourly: { hour: number; total: number }[];
  peakHour: number | null;
  pendingRequests: number;
  opnameRows: {
    productId: string;
    productName: string;
    initialStock: number;
    transferredIn: number;
    soldQty: number;
    usageQty: number;
    systemStock: number;
    physicalStock: number | null;
    variance: number | null;
    note: string | null;
  }[];
};

export async function getShiftSummary(shiftId: string): Promise<ShiftSummary | null> {
  const shift = await prisma.shift.findUnique({
    where: { id: shiftId },
    include: { branch: true, cashier: true, opnames: true },
  });
  if (!shift) return null;

  const [transactions, transfers, usages, products, pendingStockRequests] = await Promise.all([
    prisma.transaction.findMany({
      where: { shiftId },
      include: { items: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.stockTransfer.findMany({
      where: { shiftId },
      include: { items: true },
    }),
    prisma.stockUsage.findMany({
      where: { shiftId },
      orderBy: { createdAt: "asc" },
    }),
    prisma.product.findMany({ orderBy: { name: "asc" } }),
    prisma.stockCorrectionRequest.count({ where: { shiftId, status: "PENDING" } }),
  ]);

  const validTx = transactions.filter((t) => VALID_TX_STATUSES.includes(t.status));
  const pendingRequests =
    transactions.filter((t) => t.status === "EDIT_PENDING" || t.status === "VOID_PENDING").length +
    pendingStockRequests;

  let gross = 0;
  let discount = 0;
  let net = 0;
  let cashSales = 0;
  let qrisSales = 0;
  let itemCount = 0;

  const soldMap = new Map<string, { name: string; qty: number; total: number }>();
  const hourlyMap = new Map<number, number>();

  for (const tx of validTx) {
    gross += safeInt(tx.subtotal);
    discount += safeInt(tx.discountTotal);
    net += safeInt(tx.total);
    if (tx.paymentMethod === "CASH") cashSales += safeInt(tx.total);
    else qrisSales += safeInt(tx.total);
    const hour = wibHour(tx.createdAt);
    hourlyMap.set(hour, (hourlyMap.get(hour) ?? 0) + safeInt(tx.total));
    for (const item of tx.items) {
      itemCount += safeInt(item.qty);
      const prev = soldMap.get(item.productId) ?? { name: item.productName, qty: 0, total: 0 };
      prev.qty += safeInt(item.qty);
      prev.total += safeInt(item.subtotal);
      soldMap.set(item.productId, prev);
    }
  }

  const transferMap = new Map<string, number>();
  for (const transfer of transfers) {
    for (const item of transfer.items) {
      transferMap.set(item.productId, (transferMap.get(item.productId) ?? 0) + safeInt(item.qty));
    }
  }

  const usageMap = new Map<string, number>();
  const usageByCategory: Record<string, number> = {};
  for (const usage of usages) {
    usageMap.set(usage.productId, (usageMap.get(usage.productId) ?? 0) + safeInt(usage.qty));
    usageByCategory[usage.category] =
      (usageByCategory[usage.category] ?? 0) + safeInt(usage.qty);
  }

  const productMap = new Map(products.map((p) => [p.id, p]));
  const activeProducts = products.filter((p) => p.isActive);
  const relevantIds = new Set<string>([
    ...activeProducts.map((p) => p.id),
    ...transferMap.keys(),
    ...soldMap.keys(),
    ...usageMap.keys(),
  ]);

  const productRows: ProductMovementRow[] = [...relevantIds]
    .map((id) => {
      const product = productMap.get(id);
      const sold = soldMap.get(id);
      const transferredIn = transferMap.get(id) ?? 0;
      const soldQty = sold?.qty ?? 0;
      const usageQty = usageMap.get(id) ?? 0;
      return {
        productId: id,
        productName: product?.name ?? sold?.name ?? "Produk",
        category: product?.category ?? "-",
        price: safeInt(product?.price),
        initialStock: 0,
        transferredIn,
        soldQty,
        soldTotal: sold?.total ?? 0,
        usageQty,
        systemStock: Math.max(0, transferredIn - soldQty - usageQty),
      };
    })
    .sort((a, b) => a.productName.localeCompare(b.productName));

  const hourly = [...hourlyMap.entries()]
    .map(([hour, total]) => ({ hour, total }))
    .sort((a, b) => a.hour - b.hour);

  const peakHour =
    hourly.length > 0
      ? hourly.reduce((best, cur) => (cur.total > best.total ? cur : best), hourly[0]).hour
      : null;

  const transferQty = [...transferMap.values()].reduce((a, b) => a + b, 0);
  const usageQty = [...usageMap.values()].reduce((a, b) => a + b, 0);

  const expectedCash = safeInt(shift.openingCash) + cashSales;
  const actualModalCash = shift.actualModalCash;
  const actualCashSales = shift.actualCashSales;
  const actualCash =
    actualModalCash === null || actualCashSales === null
      ? 0
      : safeInt(actualModalCash) + safeInt(actualCashSales);
  const variance =
    actualModalCash === null || actualCashSales === null ? 0 : actualCash - expectedCash;
  const varianceModal =
    actualModalCash === null ? 0 : safeInt(actualModalCash) - safeInt(shift.openingCash);
  const varianceSales =
    actualCashSales === null ? 0 : safeInt(actualCashSales) - cashSales;

  const opnameByProduct = new Map(shift.opnames.map((o) => [o.productId, o]));
  const opnameRows = productRows
    .filter((row) => activeProducts.some((p) => p.id === row.productId) || opnameByProduct.has(row.productId))
    .map((row) => {
      const opname = opnameByProduct.get(row.productId);
      return {
        productId: row.productId,
        productName: row.productName,
        initialStock: row.initialStock,
        transferredIn: row.transferredIn,
        soldQty: row.soldQty,
        usageQty: row.usageQty,
        systemStock: row.systemStock,
        physicalStock: opname ? safeInt(opname.physicalStock) : null,
        variance: opname ? safeInt(opname.variance) : null,
        note: opname?.note ?? null,
      };
    });

  return {
    shift: {
      id: shift.id,
      shiftCode: shift.shiftCode ?? "-",
      status: shift.status,
      openedAt: shift.openedAt,
      closedAt: shift.closedAt,
      openingCash: safeInt(shift.openingCash),
      actualModalCash,
      actualCashSales,
      vouchersDistributed: safeInt(shift.vouchersDistributed),
      voucherNote: shift.voucherNote,
      opnameStatus: shift.opnameStatus,
      opnameAdminNote: shift.opnameAdminNote,
      opnameVerifiedAt: shift.opnameVerifiedAt,
      telegramStatus: shift.telegramStatus,
    },
    branch: {
      id: shift.branch.id,
      name: shift.branch.name,
      address: shift.branch.address,
      phone: shift.branch.phone,
    },
    cashier: { id: shift.cashier.id, name: shift.cashier.name, username: shift.cashier.username },
    totals: {
      gross,
      discount,
      net,
      cashSales,
      qrisSales,
      expectedCash,
      actualCash,
      variance,
      varianceModal,
      varianceSales,
      txCount: validTx.length,
      itemCount,
      transferQty,
      usageQty,
    },
    productRows,
    soldProducts: [...soldMap.entries()]
      .map(([productId, v]) => ({ productId, productName: v.name, qty: v.qty, total: v.total }))
      .sort((a, b) => b.qty - a.qty),
    salesByPayment: groupSalesByPayment(validTx),
    usageRows: usages.map((u) => ({
      id: u.id,
      productName: u.productName,
      qty: safeInt(u.qty),
      category: u.category,
      note: u.note,
      createdAt: u.createdAt,
    })),
    usageByCategory,
    hourly,
    peakHour,
    pendingRequests,
    opnameRows,
  };
}
