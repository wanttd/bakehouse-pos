"use server";

import { revalidatePath } from "next/cache";
import type { Prisma } from "@prisma/client";
import { prisma, withTransaction } from "@/lib/prisma";
import { requireAdmin, requireUser } from "@/lib/access";
import { ROLE, SHIFT_STATUS } from "@/lib/constants";
import { safeInt } from "@/lib/safe-number";

export type StockApprovalState = { ok?: boolean; error?: string; message?: string };

type Tx = Prisma.TransactionClient;

async function syncTransferTotal(tx: Tx, transferId: string) {
  const remaining = await tx.stockTransferItem.findMany({ where: { transferId } });
  if (remaining.length === 0) {
    await tx.stockTransfer.delete({ where: { id: transferId } });
    return;
  }
  await tx.stockTransfer.update({
    where: { id: transferId },
    data: { totalQty: remaining.reduce((a, r) => a + r.qty, 0) },
  });
}

/** newQty = null berarti hapus item. */
async function applyTransferItemChange(tx: Tx, itemId: string, newQty: number | null) {
  const item = await tx.stockTransferItem.findUnique({
    where: { id: itemId },
    include: { transfer: true },
  });
  if (!item) throw new Error("Item transfer tidak ditemukan atau sudah dihapus.");

  const branchId = item.transfer.branchId;
  const delta = (newQty ?? 0) - item.qty;

  if (delta > 0) {
    await tx.branchStock.updateMany({
      where: { branchId, productId: item.productId },
      data: { qty: { increment: delta } },
    });
  } else if (delta < 0) {
    const updated = await tx.branchStock.updateMany({
      where: { branchId, productId: item.productId, qty: { gte: -delta } },
      data: { qty: { decrement: -delta } },
    });
    if (updated.count !== 1) {
      throw new Error(
        `Stok ${item.productName} tidak mencukupi untuk perubahan ini (stok akhir tidak boleh minus).`
      );
    }
  }

  if (newQty === null) {
    await tx.stockTransferItem.delete({ where: { id: item.id } });
  } else {
    await tx.stockTransferItem.update({ where: { id: item.id }, data: { qty: newQty } });
  }
  await syncTransferTotal(tx, item.transferId);
}

/** newQty = null berarti hapus catatan pemakaian. */
async function applyUsageChange(tx: Tx, usageId: string, newQty: number | null) {
  const usage = await tx.stockUsage.findUnique({ where: { id: usageId } });
  if (!usage) throw new Error("Catatan pemakaian tidak ditemukan atau sudah dihapus.");

  const delta = (newQty ?? 0) - usage.qty; // positif = pemakaian bertambah, stok berkurang

  if (delta > 0) {
    const updated = await tx.branchStock.updateMany({
      where: { branchId: usage.branchId, productId: usage.productId, qty: { gte: delta } },
      data: { qty: { decrement: delta } },
    });
    if (updated.count !== 1) {
      throw new Error(
        `Stok ${usage.productName} tidak mencukupi untuk pemakaian ini (stok akhir tidak boleh minus).`
      );
    }
  } else if (delta < 0) {
    await tx.branchStock.updateMany({
      where: { branchId: usage.branchId, productId: usage.productId },
      data: { qty: { increment: -delta } },
    });
  }

  if (newQty === null) {
    await tx.stockUsage.delete({ where: { id: usage.id } });
  } else {
    await tx.stockUsage.update({ where: { id: usage.id }, data: { qty: newQty } });
  }
}

export async function requestStockCorrectionAction(input: {
  kind: "TRANSFER" | "USAGE";
  targetId: string;
  action: "EDIT" | "DELETE";
  proposedQty?: number;
  reason: string;
}): Promise<StockApprovalState> {
  const user = await requireUser();
  if (user.role !== ROLE.CASHIER) {
    return { ok: false, error: "Pengajuan koreksi stok dilakukan oleh kasir." };
  }
  const reason = (input.reason || "").trim();
  if (!reason) return { ok: false, error: "Alasan pengajuan wajib diisi." };

  const shift = await prisma.shift.findFirst({
    where: { cashierId: user.id, status: SHIFT_STATUS.ACTIVE },
  });
  if (!shift) return { ok: false, error: "Shift aktif tidak ditemukan." };

  let productId = "";
  let productName = "";
  let originalQty = 0;

  if (input.kind === "TRANSFER") {
    const item = await prisma.stockTransferItem.findUnique({
      where: { id: input.targetId },
      include: { transfer: true },
    });
    if (!item || item.transfer.shiftId !== shift.id) {
      return { ok: false, error: "Item transfer tidak ditemukan pada shift aktif Anda." };
    }
    productId = item.productId;
    productName = item.productName;
    originalQty = item.qty;
  } else {
    const usage = await prisma.stockUsage.findUnique({ where: { id: input.targetId } });
    if (!usage || usage.shiftId !== shift.id) {
      return { ok: false, error: "Catatan pemakaian tidak ditemukan pada shift aktif Anda." };
    }
    productId = usage.productId;
    productName = usage.productName;
    originalQty = usage.qty;
  }

  let proposedQty: number | null = null;
  if (input.action === "EDIT") {
    proposedQty = safeInt(input.proposedQty);
    if (proposedQty < 0) return { ok: false, error: "Kuantitas tidak boleh negatif." };
    if (proposedQty === originalQty) {
      return { ok: false, error: "Kuantitas usulan sama dengan nilai saat ini." };
    }
  }

  const existing = await prisma.stockCorrectionRequest.findFirst({
    where: { kind: input.kind, targetId: input.targetId, status: "PENDING" },
  });
  if (existing) {
    return { ok: false, error: "Item ini sudah memiliki pengajuan yang menunggu persetujuan." };
  }

  await prisma.stockCorrectionRequest.create({
    data: {
      kind: input.kind,
      targetId: input.targetId,
      shiftId: shift.id,
      branchId: shift.branchId,
      requesterId: user.id,
      productId,
      productName,
      originalQty,
      proposedQty,
      action: input.action,
      reason,
    },
  });

  await prisma.auditLog.create({
    data: {
      userId: user.id,
      action: "STOCK_CORRECTION_REQUEST",
      entity: input.kind,
      entityId: input.targetId,
      details: `${productName}: ${input.action} ${originalQty} -> ${proposedQty ?? "hapus"} (${reason})`,
    },
  });

  revalidatePath("/stock/transfer");
  revalidatePath("/stock/usage");
  revalidatePath("/stock/approvals");
  revalidatePath("/shift/close");
  return { ok: true, message: "Pengajuan terkirim dan menunggu persetujuan Teddy." };
}

export async function decideStockCorrectionAction(input: {
  requestId: string;
  decision: "APPROVE" | "REJECT";
  note?: string;
}): Promise<StockApprovalState> {
  const admin = await requireAdmin();
  const request = await prisma.stockCorrectionRequest.findUnique({
    where: { id: input.requestId },
  });
  if (!request) return { ok: false, error: "Pengajuan tidak ditemukan." };
  if (request.status !== "PENDING") return { ok: false, error: "Pengajuan sudah diproses." };

  const note = (input.note || "").trim() || null;

  if (input.decision === "REJECT") {
    await prisma.stockCorrectionRequest.update({
      where: { id: request.id },
      data: {
        status: "REJECTED",
        decidedById: admin.id,
        decidedAt: new Date(),
        decisionNote: note,
      },
    });
    revalidatePath("/stock/approvals");
    revalidatePath("/shift/close");
    return { ok: true, message: "Pengajuan ditolak." };
  }

  try {
    await withTransaction(async (tx) => {
      if (request.kind === "TRANSFER") {
        await applyTransferItemChange(
          tx,
          request.targetId,
          request.action === "DELETE" ? null : safeInt(request.proposedQty)
        );
      } else {
        await applyUsageChange(
          tx,
          request.targetId,
          request.action === "DELETE" ? null : safeInt(request.proposedQty)
        );
      }

      await tx.stockCorrectionRequest.update({
        where: { id: request.id },
        data: {
          status: "APPROVED",
          decidedById: admin.id,
          decidedAt: new Date(),
          decisionNote: note,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: admin.id,
          action: "STOCK_CORRECTION_APPROVE",
          entity: request.kind,
          entityId: request.targetId,
          details: `${request.productName}: ${request.action} ${request.originalQty} -> ${request.proposedQty ?? "hapus"}`,
        },
      });
    });
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Gagal menyetujui pengajuan.",
    };
  }

  revalidatePath("/stock/approvals");
  revalidatePath("/stock/transfer");
  revalidatePath("/stock/usage");
  revalidatePath("/pos");
  revalidatePath("/shift/close");
  return { ok: true, message: "Pengajuan disetujui dan stok diperbarui." };
}

export async function adminChangeStockHistoryAction(input: {
  kind: "TRANSFER" | "USAGE";
  targetId: string;
  action: "EDIT" | "DELETE";
  qty?: number;
}): Promise<StockApprovalState> {
  const admin = await requireAdmin();

  const pending = await prisma.stockCorrectionRequest.findFirst({
    where: { kind: input.kind, targetId: input.targetId, status: "PENDING" },
  });
  if (pending) {
    return { ok: false, error: "Ada pengajuan pending untuk item ini. Putuskan dulu pengajuannya." };
  }

  const newQty = input.action === "DELETE" ? null : safeInt(input.qty);
  if (newQty !== null && newQty < 0) {
    return { ok: false, error: "Kuantitas tidak boleh negatif." };
  }

  try {
    await withTransaction(async (tx) => {
      if (input.kind === "TRANSFER") {
        await applyTransferItemChange(tx, input.targetId, newQty);
      } else {
        await applyUsageChange(tx, input.targetId, newQty);
      }
      await tx.auditLog.create({
        data: {
          userId: admin.id,
          action: "STOCK_DIRECT_CHANGE",
          entity: input.kind,
          entityId: input.targetId,
          details: `${input.action} langsung: ${newQty ?? "hapus"}`,
        },
      });
    });
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Gagal mengubah data stok.",
    };
  }

  revalidatePath("/stock/approvals");
  revalidatePath("/stock/transfer");
  revalidatePath("/stock/usage");
  revalidatePath("/pos");
  revalidatePath("/shift/close");
  return { ok: true, message: "Perubahan stok langsung diterapkan." };
}
