import "server-only";
import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "./prisma";
import { wibDateKey } from "./format";

type Db = PrismaClient | Prisma.TransactionClient;

export function buildInvoicePrefix(
  kind: "IN" | "OUT",
  branchCode: string,
  date: Date = new Date()
): string {
  const ymd = wibDateKey(date).replace(/-/g, "");
  const code = (branchCode || "CABANG").toUpperCase().replace(/[^A-Z0-9-]/g, "");
  return `INV-${kind}/${ymd}/${code}-`;
}

export async function nextStockInvoiceNo(
  db: Db,
  kind: "IN" | "OUT",
  branchCode: string,
  date: Date = new Date()
): Promise<string> {
  const prefix = buildInvoicePrefix(kind, branchCode, date);
  const rows =
    kind === "IN"
      ? await db.stockTransfer.findMany({
          where: { invoiceNo: { startsWith: prefix } },
          select: { invoiceNo: true },
        })
      : await db.stockUsage.findMany({
          where: { invoiceNo: { startsWith: prefix } },
          select: { invoiceNo: true },
        });

  const max = rows.reduce((acc, row) => {
    const seq = Number((row.invoiceNo ?? "").slice(prefix.length));
    return Number.isFinite(seq) && seq > acc ? seq : acc;
  }, 0);

  return prefix + String(max + 1).padStart(4, "0");
}

/** Normalisasi riwayat lama tanpa nomor invoice (dijalankan sekali saat data null). */
export async function ensureStockInvoiceNumbers(): Promise<void> {
  const branches = await prisma.branch.findMany({ select: { id: true, code: true } });
  const branchMap = new Map(branches.map((b) => [b.id, b.code]));

  const transfers = await prisma.stockTransfer.findMany({
    where: { invoiceNo: null },
    orderBy: { createdAt: "asc" },
    select: { id: true, branchId: true, createdAt: true },
  });
  for (const transfer of transfers) {
    const invoiceNo = await nextStockInvoiceNo(
      prisma,
      "IN",
      branchMap.get(transfer.branchId) ?? "CABANG",
      transfer.createdAt
    );
    await prisma.stockTransfer.update({ where: { id: transfer.id }, data: { invoiceNo } });
  }

  const usages = await prisma.stockUsage.findMany({
    where: { invoiceNo: null },
    orderBy: { createdAt: "asc" },
    select: { id: true, branchId: true, createdAt: true },
  });
  for (const usage of usages) {
    const invoiceNo = await nextStockInvoiceNo(
      prisma,
      "OUT",
      branchMap.get(usage.branchId) ?? "CABANG",
      usage.createdAt
    );
    await prisma.stockUsage.update({ where: { id: usage.id }, data: { invoiceNo } });
  }
}
