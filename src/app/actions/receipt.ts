"use server";

import { prisma, withTransaction } from "@/lib/prisma";
import { requireUser } from "@/lib/access";
import { isValidWhatsapp, normalizeWhatsapp } from "@/lib/whatsapp";
import { safeInt } from "@/lib/safe-number";

export type ReceiptLogInput = {
  transactionId?: string;
  branchId: string;
  whatsapp: string;
  total: number;
  productName?: string;
};

export async function logReceiptSendAction(
  input: ReceiptLogInput
): Promise<{ ok: boolean; error?: string; whatsapp?: string }> {
  await requireUser();

  const whatsapp = normalizeWhatsapp(input.whatsapp);
  if (!isValidWhatsapp(whatsapp)) {
    return { ok: false, error: "Nomor WhatsApp tidak valid (9-15 digit, contoh 08xx)." };
  }

  const branch = await prisma.branch.findUnique({ where: { id: input.branchId } });
  if (!branch) return { ok: false, error: "Cabang tidak ditemukan." };

  const total = safeInt(input.total);
  const now = new Date();

  await withTransaction(async (tx) => {
    const existingLog = input.transactionId
      ? await tx.receiptLog.findFirst({ where: { transactionId: input.transactionId } })
      : null;

    const customer = await tx.customer.upsert({
      where: { whatsapp },
      create: {
        whatsapp,
        lastBranchId: branch.id,
        totalTransactions: 1,
        totalSpend: total,
        lastReceiptSentAt: now,
        lastProductName: input.productName ?? null,
      },
      update: existingLog
        ? { lastBranchId: branch.id, lastReceiptSentAt: now }
        : {
            lastBranchId: branch.id,
            totalTransactions: { increment: 1 },
            totalSpend: { increment: total },
            lastReceiptSentAt: now,
            lastProductName: input.productName ?? null,
          },
    });

    if (existingLog) {
      await tx.receiptLog.update({
        where: { id: existingLog.id },
        data: { sentAt: now, branchId: branch.id },
      });
    } else {
      await tx.receiptLog.create({
        data: {
          customerId: customer.id,
          transactionId: input.transactionId ?? null,
          branchId: branch.id,
          whatsapp,
          total,
          sentAt: now,
        },
      });
    }

    if (input.transactionId) {
      await tx.transaction.update({
        where: { id: input.transactionId },
        data: { customerWhatsapp: whatsapp },
      });
    }
  });

  return { ok: true, whatsapp };
}
