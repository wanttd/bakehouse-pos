"use server";

import { revalidatePath } from "next/cache";
import { prisma, withTransaction } from "@/lib/prisma";
import { requireUser } from "@/lib/access";
import { safeInt } from "@/lib/safe-number";
import { wibDateKey } from "@/lib/format";
import { SHIFT_STATUS } from "@/lib/constants";
import { computeDiscountTotal, type ManualDiscount } from "@/lib/pricing";

export type CartItemInput = { productId: string; qty: number };

export type SaleInput = {
  items: CartItemInput[];
  discountId?: string | null;
  manualDiscount?: ManualDiscount | null;
  paymentMethod: "CASH" | "QRIS";
  paidAmount: number;
  qrisRef?: string;
};

export type SaleResult = {
  ok: boolean;
  error?: string;
  transactionId?: string;
  invoiceNo?: string;
};

export async function createSaleAction(input: SaleInput): Promise<SaleResult> {
  const user = await requireUser();

  const shift = await prisma.shift.findFirst({
    where: { cashierId: user.id, status: SHIFT_STATUS.ACTIVE },
  });
  if (!shift) return { ok: false, error: "Shift aktif tidak ditemukan. Buka shift terlebih dahulu." };

  // Aggregate and sanitize incoming items.
  const qtyMap = new Map<string, number>();
  for (const item of input.items ?? []) {
    const qty = safeInt(item.qty);
    if (!item.productId || qty <= 0) continue;
    qtyMap.set(item.productId, (qtyMap.get(item.productId) ?? 0) + qty);
  }
  if (qtyMap.size === 0) return { ok: false, error: "Keranjang masih kosong." };

  const products = await prisma.product.findMany({
    where: { id: { in: [...qtyMap.keys()] }, isActive: true },
  });
  if (products.length !== qtyMap.size) {
    return { ok: false, error: "Ada produk yang tidak ditemukan atau nonaktif." };
  }

  const items = products.map((p) => {
    const qty = qtyMap.get(p.id) ?? 0;
    return {
      productId: p.id,
      productName: p.name,
      unitPrice: safeInt(p.price),
      qty,
      subtotal: safeInt(p.price) * qty,
    };
  });
  const subtotal = items.reduce((acc, i) => acc + i.subtotal, 0);

  let discountTotal = 0;
  let discountLabel: string | null = null;

  if (input.discountId) {
    const discount = await prisma.discount.findFirst({
      where: { id: input.discountId, isActive: true },
    });
    if (!discount) return { ok: false, error: "Promo tidak ditemukan atau sudah tidak aktif." };
    if (subtotal < discount.minSpend) {
      return { ok: false, error: `Promo ${discount.name} minimal belanja Rp ${discount.minSpend.toLocaleString("id-ID")}.` };
    }
    discountTotal = computeDiscountTotal(
      subtotal,
      items,
      {
        id: discount.id,
        name: discount.name,
        type: discount.type,
        value: discount.value,
        minSpend: discount.minSpend,
        productId: discount.productId,
      },
      null
    );
    discountLabel = discount.name;
  } else if (input.manualDiscount) {
    const manual = input.manualDiscount;
    discountTotal = computeDiscountTotal(subtotal, items, null, {
      type: manual.type === "PERCENT" ? "PERCENT" : "NOMINAL",
      value: safeInt(manual.value),
    });
    discountLabel =
      manual.type === "PERCENT" ? `Diskon ${safeInt(manual.value)}%` : `Diskon Rp ${safeInt(manual.value).toLocaleString("id-ID")}`;
  }

  const total = Math.max(0, subtotal - discountTotal);
  const paymentMethod = input.paymentMethod === "QRIS" ? "QRIS" : "CASH";
  let paidAmount = safeInt(input.paidAmount);
  let changeAmount = 0;

  if (paymentMethod === "CASH") {
    if (paidAmount < total) {
      return { ok: false, error: "Uang tunai yang dibayarkan kurang dari total belanja." };
    }
    changeAmount = paidAmount - total;
  } else {
    paidAmount = total;
    changeAmount = 0;
  }

  const qrisRef = String(input.qrisRef || "").trim() || null;

  try {
    const result = await withTransaction(async (tx) => {
      const dateKey = wibDateKey(new Date()).replace(/-/g, "");
      const startOfDay = new Date(`${wibDateKey(new Date())}T00:00:00+07:00`);
      const endOfDay = new Date(`${wibDateKey(new Date())}T23:59:59.999+07:00`);
      const todayCount = await tx.transaction.count({
        where: { createdAt: { gte: startOfDay, lte: endOfDay } },
      });

      let invoiceNo = "";
      for (let seq = todayCount + 1; seq < todayCount + 50; seq++) {
        const candidate = `INV-${dateKey}-${String(seq).padStart(3, "0")}`;
        const exists = await tx.transaction.findUnique({ where: { invoiceNo: candidate }, select: { id: true } });
        if (!exists) {
          invoiceNo = candidate;
          break;
        }
      }
      if (!invoiceNo) throw new Error("Gagal membuat nomor struk. Coba lagi.");

      for (const item of items) {
        const updated = await tx.branchStock.updateMany({
          where: {
            branchId: shift.branchId,
            productId: item.productId,
            qty: { gte: item.qty },
          },
          data: { qty: { decrement: item.qty } },
        });
        if (updated.count !== 1) {
          throw new Error(`Stok ${item.productName} tidak mencukupi atau habis.`);
        }
      }

      const transaction = await tx.transaction.create({
        data: {
          invoiceNo,
          branchId: shift.branchId,
          shiftId: shift.id,
          cashierId: user.id,
          paymentMethod,
          subtotal,
          discountTotal,
          discountLabel,
          total,
          paidAmount,
          changeAmount,
          qrisRef,
          status: "COMPLETED",
          items: { create: items },
        },
      });

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "SALE_CREATE",
          entity: "Transaction",
          entityId: transaction.id,
          details: `${invoiceNo} total ${total}`,
        },
      });

      return { id: transaction.id, invoiceNo };
    });

    revalidatePath("/pos");
    revalidatePath("/transactions");
    return { ok: true, transactionId: result.id, invoiceNo: result.invoiceNo };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Transaksi gagal disimpan.",
    };
  }
}
