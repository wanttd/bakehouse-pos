"use server";

import { revalidatePath } from "next/cache";
import { prisma, withTransaction } from "@/lib/prisma";
import { requireAdmin, requireUser } from "@/lib/access";
import { ROLE } from "@/lib/constants";

export type BranchDeleteState = { ok?: boolean; error?: string; message?: string };

export async function deleteBranchAction(input: {
  branchId: string;
  confirmText: string;
}): Promise<BranchDeleteState> {
  const admin = await requireAdmin();

  const branch = await prisma.branch.findUnique({ where: { id: input.branchId } });
  if (!branch) return { error: "Cabang tidak ditemukan." };

  if (input.confirmText.trim().toUpperCase() !== branch.code.toUpperCase()) {
    return { error: `Ketik kode cabang "${branch.code}" untuk mengonfirmasi penghapusan.` };
  }

  const activeShift = await prisma.shift.findFirst({
    where: { branchId: branch.id, status: "ACTIVE" },
  });
  if (activeShift) {
    return {
      error: "Masih ada shift aktif di cabang ini. Tutup shift terlebih dahulu sebelum menghapus cabang.",
    };
  }

  try {
    await withTransaction(async (tx) => {
      await tx.receiptLog.deleteMany({ where: { branchId: branch.id } });
      await tx.transaction.deleteMany({ where: { branchId: branch.id } });
      await tx.stockTransfer.deleteMany({ where: { branchId: branch.id } });
      await tx.stockUsage.deleteMany({ where: { branchId: branch.id } });
      await tx.stockCorrectionRequest.deleteMany({ where: { branchId: branch.id } });
      await tx.shiftStockOpname.deleteMany({ where: { shift: { branchId: branch.id } } });
      await tx.shift.deleteMany({ where: { branchId: branch.id } });
      await tx.customer.updateMany({
        where: { lastBranchId: branch.id },
        data: { lastBranchId: null },
      });
      await tx.user.updateMany({
        where: { branchId: branch.id },
        data: { branchId: null },
      });
      await tx.branchStock.deleteMany({ where: { branchId: branch.id } });
      await tx.branch.delete({ where: { id: branch.id } });

      await tx.auditLog.create({
        data: {
          userId: admin.id,
          action: "BRANCH_DELETE",
          entity: "Branch",
          entityId: branch.id,
          details: `Hapus cabang ${branch.name} (${branch.code}) beserta seluruh datanya`,
        },
      });
    });
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Gagal menghapus cabang.",
    };
  }

  revalidatePath("/settings");
  revalidatePath("/dashboard");
  revalidatePath("/transactions");
  revalidatePath("/reports");
  revalidatePath("/notifications");
  revalidatePath("/customers");
  return { ok: true, message: `Cabang ${branch.name} beserta seluruh datanya berhasil dihapus.` };
}

export async function moveActiveShiftBranchAction(input: {
  shiftId: string;
  targetBranchId: string;
}): Promise<{ ok: boolean; error?: string; message?: string }> {
  const admin = await requireUser();
  if (admin.role !== ROLE.SUPER_ADMIN) {
    return { ok: false, error: "Hanya Super Admin yang dapat memindahkan cabang shift." };
  }

  const shift = await prisma.shift.findUnique({
    where: { id: input.shiftId },
    include: { branch: true, cashier: true },
  });
  if (!shift) return { ok: false, error: "Shift tidak ditemukan." };
  if (shift.status !== "ACTIVE") {
    return { ok: false, error: "Hanya shift yang masih aktif yang dapat dipindahkan." };
  }
  if (input.targetBranchId === shift.branchId) {
    return { ok: false, error: "Pilih cabang tujuan yang berbeda dari cabang sekarang." };
  }

  const target = await prisma.branch.findUnique({ where: { id: input.targetBranchId } });
  if (!target || !target.isActive) {
    return { ok: false, error: "Cabang tujuan tidak ditemukan atau sedang nonaktif." };
  }

  const targetShift = await prisma.shift.findFirst({
    where: { branchId: target.id, status: "ACTIVE" },
  });
  if (targetShift) {
    return { ok: false, error: "Cabang tujuan masih memiliki shift aktif. Tutup shift tersebut dulu." };
  }

  try {
    await withTransaction(async (tx) => {
      await tx.transaction.updateMany({
        where: { shiftId: shift.id },
        data: { branchId: target.id },
      });
      await tx.receiptLog.updateMany({
        where: { transaction: { shiftId: shift.id } },
        data: { branchId: target.id },
      });
      await tx.stockTransfer.updateMany({
        where: { shiftId: shift.id },
        data: { branchId: target.id },
      });
      await tx.stockUsage.updateMany({
        where: { shiftId: shift.id },
        data: { branchId: target.id },
      });
      await tx.stockCorrectionRequest.updateMany({
        where: { shiftId: shift.id },
        data: { branchId: target.id },
      });

      // Stok fisik dihitung ulang dari ledger shift (masuk - pakai - sales) lalu
      // MENGGANTIKAN stok cabang tujuan, agar tidak dobel dengan sisa shift lama.
      const [allProducts, transferItems, usageRows, saleItems] = await Promise.all([
        tx.product.findMany({ select: { id: true } }),
        tx.stockTransferItem.findMany({
          where: { transfer: { shiftId: shift.id } },
          select: { productId: true, qty: true },
        }),
        tx.stockUsage.findMany({
          where: { shiftId: shift.id },
          select: { productId: true, qty: true },
        }),
        tx.transactionItem.findMany({
          where: { transaction: { shiftId: shift.id, status: { not: "VOIDED" } } },
          select: { productId: true, qty: true },
        }),
      ]);

      const expectedStock = new Map<string, number>(allProducts.map((p) => [p.id, 0]));
      for (const item of transferItems) {
        expectedStock.set(item.productId, (expectedStock.get(item.productId) ?? 0) + item.qty);
      }
      for (const usage of usageRows) {
        expectedStock.set(usage.productId, (expectedStock.get(usage.productId) ?? 0) - usage.qty);
      }
      for (const item of saleItems) {
        expectedStock.set(item.productId, (expectedStock.get(item.productId) ?? 0) - item.qty);
      }

      await tx.branchStock.updateMany({ where: { branchId: target.id }, data: { qty: 0 } });
      for (const [productId, rawQty] of expectedStock) {
        const qty = Math.max(0, rawQty);
        if (qty > 0) {
          await tx.branchStock.upsert({
            where: { branchId_productId: { branchId: target.id, productId } },
            create: { branchId: target.id, productId, qty },
            update: { qty },
          });
        }
      }
      await tx.branchStock.updateMany({ where: { branchId: shift.branchId }, data: { qty: 0 } });

      await tx.shift.update({
        where: { id: shift.id },
        data: { branchId: target.id },
      });

      await tx.auditLog.create({
        data: {
          userId: admin.id,
          action: "SHIFT_MOVE_BRANCH",
          entity: "Shift",
          entityId: shift.id,
          details: `Pindah cabang ${shift.branch.name} -> ${target.name} (${shift.shiftCode ?? shift.id})`,
        },
      });
    });
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Gagal memindahkan cabang shift.",
    };
  }

  revalidatePath("/transactions");
  revalidatePath("/pos");
  revalidatePath("/stock");
  revalidatePath("/reports");
  revalidatePath("/notifications");
  return {
    ok: true,
    message: `Shift ${shift.shiftCode ?? ""} dipindahkan dari ${shift.branch.name} ke ${target.name}.`,
  };
}
