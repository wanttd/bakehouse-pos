"use server";

import { revalidatePath } from "next/cache";
import { prisma, withTransaction } from "@/lib/prisma";
import { requireAdmin } from "@/lib/access";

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
