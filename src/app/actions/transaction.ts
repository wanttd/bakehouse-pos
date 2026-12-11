"use server";

import { revalidatePath } from "next/cache";
import { prisma, withTransaction } from "@/lib/prisma";
import { requireUser } from "@/lib/access";
import { ROLE, SHIFT_STATUS } from "@/lib/constants";
import { safeInt } from "@/lib/safe-number";

export type TxState = { ok: boolean; error?: string; message?: string };

type EditProposal = {
  items: { productId: string; qty: number }[];
  discountTotal: number;
  paymentMethod: "CASH" | "QRIS";
};

export async function requestTransactionAction(input: {
  transactionId: string;
  type: "EDIT" | "VOID";
  reason: string;
  proposal?: EditProposal;
}): Promise<TxState> {
  const user = await requireUser();
  const reason = (input.reason || "").trim();
  if (!reason) return { ok: false, error: "Alasan pengajuan wajib diisi." };

  const shift = await prisma.shift.findFirst({
    where: { cashierId: user.id, status: SHIFT_STATUS.ACTIVE },
  });
  if (!shift) return { ok: false, error: "Shift aktif tidak ditemukan." };

  const tx = await prisma.transaction.findUnique({
    where: { id: input.transactionId },
    include: { items: true },
  });
  if (!tx || tx.shiftId !== shift.id) {
    return { ok: false, error: "Transaksi tidak ditemukan pada shift aktif Anda." };
  }
  if (tx.status !== "COMPLETED") {
    return { ok: false, error: "Hanya transaksi berstatus Selesai (Valid) yang bisa diajukan." };
  }

  let proposalForSnapshot: (EditProposal & {
    items: { productId: string; qty: number; productName?: string }[];
  }) | null = null;

  if (input.type === "EDIT") {
    const proposal = input.proposal;
    if (!proposal || proposal.items.length === 0) {
      return { ok: false, error: "Usulan perubahan item tidak boleh kosong." };
    }
    const qtyMap = new Map<string, number>();
    for (const item of proposal.items) {
      const qty = safeInt(item.qty);
      if (qty > 0) qtyMap.set(item.productId, (qtyMap.get(item.productId) ?? 0) + qty);
    }
    if (qtyMap.size === 0) return { ok: false, error: "Usulan perubahan item tidak valid." };
    const products = await prisma.product.findMany({
      where: { id: { in: [...qtyMap.keys()] }, isActive: true },
    });
    if (products.length !== qtyMap.size) {
      return { ok: false, error: "Ada produk usulan yang tidak ditemukan/nonaktif." };
    }
    const nameMap = new Map(products.map((p) => [p.id, p.name]));
    proposalForSnapshot = {
      ...proposal,
      items: [...qtyMap.entries()].map(([productId, qty]) => ({
        productId,
        qty,
        productName: nameMap.get(productId) ?? productId,
      })),
    };
  }

  const original = {
    items: tx.items.map((i) => ({
      productId: i.productId,
      productName: i.productName,
      qty: i.qty,
      unitPrice: i.unitPrice,
      subtotal: i.subtotal,
    })),
    subtotal: tx.subtotal,
    discountTotal: tx.discountTotal,
    total: tx.total,
    paymentMethod: tx.paymentMethod,
  };

  const snapshot = JSON.stringify({
    original,
    proposed: input.type === "EDIT" ? proposalForSnapshot : undefined,
  });

  await prisma.transaction.update({
    where: { id: tx.id },
    data: {
      status: input.type === "EDIT" ? "EDIT_PENDING" : "VOID_PENDING",
      requestType: input.type,
      requestReason: reason,
      requestedAt: new Date(),
      snapshot,
    },
  });

  await prisma.auditLog.create({
    data: {
      userId: user.id,
      action: input.type === "EDIT" ? "TX_EDIT_REQUEST" : "TX_VOID_REQUEST",
      entity: "Transaction",
      entityId: tx.id,
      details: `${tx.invoiceNo}: ${reason}`,
    },
  });

  revalidatePath("/transactions");
  return { ok: true, message: "Pengajuan terkirim dan menunggu persetujuan Teddy." };
}

export async function decideTransactionAction(input: {
  transactionId: string;
  decision: "APPROVE" | "REJECT";
  note?: string;
}): Promise<TxState> {
  const admin = await requireUser();
  if (admin.role !== ROLE.SUPER_ADMIN) {
    return { ok: false, error: "Hanya Super Admin yang dapat menyetujui pengajuan." };
  }

  const note = (input.note || "").trim() || null;

  try {
    await withTransaction(async (txn) => {
      const tx = await txn.transaction.findUnique({
        where: { id: input.transactionId },
        include: { items: true },
      });
      if (!tx) throw new Error("Transaksi tidak ditemukan.");
      if (tx.status !== "EDIT_PENDING" && tx.status !== "VOID_PENDING") {
        throw new Error("Transaksi ini tidak sedang menunggu persetujuan.");
      }

      if (input.decision === "REJECT") {
        await txn.transaction.update({
          where: { id: tx.id },
          data: {
            status: "COMPLETED",
            requestType: null,
            requestReason: null,
            requestedAt: null,
            snapshot: null,
            decidedById: admin.id,
            decidedAt: new Date(),
            decisionNote: note,
          },
        });
        await txn.auditLog.create({
          data: {
            userId: admin.id,
            action: "TX_REQUEST_REJECT",
            entity: "Transaction",
            entityId: tx.id,
            details: `${tx.invoiceNo}: ${note ?? "ditolak"}`,
          },
        });
        return;
      }

      if (tx.status === "VOID_PENDING") {
        for (const item of tx.items) {
          await txn.branchStock.updateMany({
            where: { branchId: tx.branchId, productId: item.productId },
            data: { qty: { increment: item.qty } },
          });
        }
        await txn.transaction.update({
          where: { id: tx.id },
          data: {
            status: "VOIDED",
            decidedById: admin.id,
            decidedAt: new Date(),
            decisionNote: note,
          },
        });
        await txn.auditLog.create({
          data: {
            userId: admin.id,
            action: "TX_VOID_APPROVE",
            entity: "Transaction",
            entityId: tx.id,
            details: `${tx.invoiceNo}: disetujui void. Stok dikembalikan.`,
          },
        });
        return;
      }

      // EDIT approval
      const snapshot = tx.snapshot ? (JSON.parse(tx.snapshot) as { proposed?: EditProposal }) : {};
      const proposal = snapshot.proposed;
      if (!proposal) throw new Error("Data usulan perubahan tidak ditemukan.");

      const qtyMap = new Map<string, number>();
      for (const item of proposal.items) {
        const qty = safeInt(item.qty);
        if (qty > 0) qtyMap.set(item.productId, (qtyMap.get(item.productId) ?? 0) + qty);
      }
      if (qtyMap.size === 0) throw new Error("Usulan perubahan tidak valid.");

      const products = await txn.product.findMany({
        where: { id: { in: [...qtyMap.keys()] }, isActive: true },
      });
      if (products.length !== qtyMap.size) {
        throw new Error("Ada produk usulan yang tidak ditemukan/nonaktif.");
      }

      const newItems = products.map((p) => {
        const qty = qtyMap.get(p.id) ?? 0;
        return {
          productId: p.id,
          productName: p.name,
          unitPrice: p.price,
          qty,
          subtotal: p.price * qty,
        };
      });
      const subtotal = newItems.reduce((a, i) => a + i.subtotal, 0);
      const discountTotal = Math.max(0, Math.min(subtotal, safeInt(proposal.discountTotal)));
      const total = subtotal - discountTotal;
      const paymentMethod = proposal.paymentMethod === "QRIS" ? "QRIS" : "CASH";

      // Stock delta: positive = return to branch, negative = take from branch.
      const oldMap = new Map<string, number>();
      for (const item of tx.items) oldMap.set(item.productId, (oldMap.get(item.productId) ?? 0) + item.qty);

      const allIds = new Set([...oldMap.keys(), ...qtyMap.keys()]);
      for (const productId of allIds) {
        const delta = (oldMap.get(productId) ?? 0) - (qtyMap.get(productId) ?? 0);
        if (delta > 0) {
          await txn.branchStock.updateMany({
            where: { branchId: tx.branchId, productId },
            data: { qty: { increment: delta } },
          });
        } else if (delta < 0) {
          const updated = await txn.branchStock.updateMany({
            where: { branchId: tx.branchId, productId, qty: { gte: -delta } },
            data: { qty: { decrement: -delta } },
          });
          if (updated.count !== 1) throw new Error("Stok tidak mencukupi untuk perubahan ini.");
        }
      }

      const paidAmount =
        paymentMethod === "CASH" ? Math.max(total, tx.paidAmount) : total;
      const changeAmount = paymentMethod === "CASH" ? Math.max(0, paidAmount - total) : 0;

      await txn.transactionItem.deleteMany({ where: { transactionId: tx.id } });
      await txn.transaction.update({
        where: { id: tx.id },
        data: {
          status: "EDITED",
          items: { create: newItems },
          subtotal,
          discountTotal,
          total,
          paymentMethod,
          paidAmount,
          changeAmount,
          decidedById: admin.id,
          decidedAt: new Date(),
          decisionNote: note,
        },
      });
      await txn.auditLog.create({
        data: {
          userId: admin.id,
          action: "TX_EDIT_APPROVE",
          entity: "Transaction",
          entityId: tx.id,
          details: `${tx.invoiceNo}: disetujui edit. Total baru ${total}.`,
        },
      });
    });
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Gagal memproses keputusan.",
    };
  }

  revalidatePath("/transactions");
  revalidatePath("/pos");
  return {
    ok: true,
    message: input.decision === "APPROVE" ? "Pengajuan disetujui." : "Pengajuan ditolak.",
  };
}
