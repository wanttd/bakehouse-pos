"use server";

import { revalidatePath } from "next/cache";
import { prisma, withTransaction } from "@/lib/prisma";
import { requireUser } from "@/lib/access";
import { safeInt } from "@/lib/safe-number";
import { nextStockInvoiceNo } from "@/lib/invoice";
import { SHIFT_STATUS } from "@/lib/constants";

export type StockState = { error?: string; success?: string; invoiceNo?: string };

export async function saveTransferAction(
  _prev: StockState,
  formData: FormData
): Promise<StockState> {
  const user = await requireUser();
  const shift = await prisma.shift.findFirst({
    where: { cashierId: user.id, status: SHIFT_STATUS.ACTIVE },
  });
  if (!shift) return { error: "Shift aktif tidak ditemukan." };

  const reference = String(formData.get("reference") || "").trim() || null;
  const products = await prisma.product.findMany({ where: { isActive: true } });

  const entries = products
    .map((p) => ({ product: p, qty: safeInt(formData.get(`qty_${p.id}`)) }))
    .filter((e) => e.qty > 0);

  if (entries.length === 0) {
    return { error: "Isi minimal 1 produk dengan kuantitas masuk minimal 1." };
  }
  if (entries.some((e) => e.qty < 0)) {
    return { error: "Kuantitas tidak boleh negatif." };
  }

  await withTransaction(async (tx) => {
    const active = await tx.shift.findFirst({
      where: { id: shift.id, status: SHIFT_STATUS.ACTIVE },
    });
    if (!active) throw new Error("Shift sudah tidak aktif.");

    const branch = await tx.branch.findUnique({ where: { id: shift.branchId } });
    const invoiceNo = await nextStockInvoiceNo(tx, "IN", branch?.code ?? "CABANG");

    const transfer = await tx.stockTransfer.create({
      data: {
        invoiceNo,
        shiftId: shift.id,
        branchId: shift.branchId,
        userId: user.id,
        reference,
        totalQty: entries.reduce((acc, e) => acc + e.qty, 0),
        items: {
          create: entries.map((e) => ({
            productId: e.product.id,
            productName: e.product.name,
            qty: e.qty,
          })),
        },
      },
    });

    for (const entry of entries) {
      await tx.branchStock.upsert({
        where: {
          branchId_productId: { branchId: shift.branchId, productId: entry.product.id },
        },
        create: { branchId: shift.branchId, productId: entry.product.id, qty: entry.qty },
        update: { qty: { increment: entry.qty } },
      });
    }

    await tx.auditLog.create({
      data: {
        userId: user.id,
        action: "STOCK_TRANSFER_IN",
        entity: "StockTransfer",
        entityId: transfer.id,
        details: `Transfer masuk ${entries.length} produk, total ${entries.reduce((a, e) => a + e.qty, 0)} pcs`,
      },
    });
  });

  revalidatePath("/pos");
  revalidatePath("/stock/transfer");
  return { success: "Transfer stok masuk berhasil disimpan." };
}

export async function saveUsageAction(
  _prev: StockState,
  formData: FormData
): Promise<StockState> {
  const user = await requireUser();
  const shift = await prisma.shift.findFirst({
    where: { cashierId: user.id, status: SHIFT_STATUS.ACTIVE },
  });
  if (!shift) return { error: "Shift aktif tidak ditemukan." };

  const category = String(formData.get("category") || "");
  const note = String(formData.get("note") || "").trim() || null;

  if (!["TESTER", "SPOILAGE", "OPERATIONAL"].includes(category)) {
    return { error: "Pilih kategori pemakaian." };
  }
  if (!note) return { error: "Keterangan pemakaian wajib diisi." };

  const qtyMap = new Map<string, number>();
  for (let i = 0; i < 50; i++) {
    const productId = String(formData.get(`item_${i}_productId`) || "");
    if (!productId) continue;
    const qty = safeInt(formData.get(`item_${i}_qty`));
    if (qty > 0) qtyMap.set(productId, (qtyMap.get(productId) ?? 0) + qty);
  }
  if (qtyMap.size === 0) {
    return { error: "Tambahkan minimal 1 produk dengan kuantitas minimal 1." };
  }

  const products = await prisma.product.findMany({
    where: { id: { in: [...qtyMap.keys()] }, isActive: true },
  });
  if (products.length !== qtyMap.size) {
    return { error: "Ada produk yang tidak ditemukan atau nonaktif." };
  }

  const stocks = await prisma.branchStock.findMany({
    where: { branchId: shift.branchId, productId: { in: [...qtyMap.keys()] } },
  });
  const stockMap = new Map(stocks.map((s) => [s.productId, s.qty]));
  for (const product of products) {
    const needed = qtyMap.get(product.id) ?? 0;
    const available = stockMap.get(product.id) ?? 0;
    if (available < needed) {
      return { error: `Stok ${product.name} tidak mencukupi (tersedia ${available}).` };
    }
  }

  let invoiceNo = "";
  try {
    await withTransaction(async (tx) => {
      const branch = await tx.branch.findUnique({ where: { id: shift.branchId } });
      invoiceNo = await nextStockInvoiceNo(tx, "OUT", branch?.code ?? "CABANG");

      for (const product of products) {
        const qty = qtyMap.get(product.id) ?? 0;
        const updated = await tx.branchStock.updateMany({
          where: { branchId: shift.branchId, productId: product.id, qty: { gte: qty } },
          data: { qty: { decrement: qty } },
        });
        if (updated.count !== 1) {
          throw new Error(`Stok ${product.name} tidak mencukupi untuk pemakaian ini.`);
        }

        await tx.stockUsage.create({
          data: {
            invoiceNo,
            shiftId: shift.id,
            branchId: shift.branchId,
            userId: user.id,
            productId: product.id,
            productName: product.name,
            qty,
            category,
            note,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "STOCK_USAGE",
          entity: "StockUsage",
          details: `${products.length} produk pada invoice ${invoiceNo} (${category})`,
        },
      });
    });
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Gagal menyimpan pemakaian barang.",
    };
  }

  revalidatePath("/pos");
  revalidatePath("/stock/usage");
  return { success: `Pemakaian barang berhasil dicatat (${invoiceNo}).`, invoiceNo };
}
