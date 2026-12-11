"use server";

import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/access";
import { ROLE } from "@/lib/constants";

export type CustomerDetail = {
  customer: {
    id: string;
    whatsapp: string;
    totalTransactions: number;
    totalSpend: number;
    lastReceiptSentAt: string | null;
    lastProductName: string | null;
    lastBranchName: string | null;
  };
  logs: {
    id: string;
    sentAt: string;
    branchName: string;
    total: number;
    invoiceNo: string | null;
    items: { productName: string; qty: number; subtotal: number }[];
  }[];
};

export async function getCustomerDetailAction(
  customerId: string
): Promise<CustomerDetail | null> {
  const user = await requireUser();
  if (user.role !== ROLE.SUPER_ADMIN) return null;

  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    include: { lastBranch: true },
  });
  if (!customer) return null;

  const logs = await prisma.receiptLog.findMany({
    where: { customerId },
    include: {
      branch: true,
      transaction: { include: { items: true } },
    },
    orderBy: { sentAt: "desc" },
    take: 50,
  });

  return {
    customer: {
      id: customer.id,
      whatsapp: customer.whatsapp,
      totalTransactions: customer.totalTransactions,
      totalSpend: customer.totalSpend,
      lastReceiptSentAt: customer.lastReceiptSentAt?.toISOString() ?? null,
      lastProductName: customer.lastProductName,
      lastBranchName: customer.lastBranch?.name ?? null,
    },
    logs: logs.map((log) => ({
      id: log.id,
      sentAt: log.sentAt.toISOString(),
      branchName: log.branch.name,
      total: log.total,
      invoiceNo: log.transaction?.invoiceNo ?? null,
      items:
        log.transaction?.items.map((i) => ({
          productName: i.productName,
          qty: i.qty,
          subtotal: i.subtotal,
        })) ?? [],
    })),
  };
}
