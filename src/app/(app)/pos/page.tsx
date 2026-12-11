import { redirect } from "next/navigation";
import { requireActiveShift } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { getReceiptConfig } from "@/lib/settings";
import { PosClient } from "./pos-client";

export default async function PosPage() {
  const { shift } = await requireActiveShift();
  if (!shift) redirect("/dashboard");

  const [products, stocks, discounts, config] = await Promise.all([
    prisma.product.findMany({
      where: { isActive: true },
      orderBy: [{ category: "asc" }, { name: "asc" }],
    }),
    prisma.branchStock.findMany({ where: { branchId: shift.branchId } }),
    prisma.discount.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    getReceiptConfig(),
  ]);

  const stockMap = new Map(stocks.map((s) => [s.productId, s.qty]));

  return (
    <PosClient
      branch={{
        id: shift.branch.id,
        name: shift.branch.name,
        address: shift.branch.address,
        phone: shift.branch.phone,
      }}
      cashierName={shift.cashier.name}
      shiftCode={shift.shiftCode ?? "-"}
      products={products.map((p) => ({
        id: p.id,
        name: p.name,
        category: p.category,
        price: p.price,
        stock: stockMap.get(p.id) ?? 0,
      }))}
      discounts={discounts.map((d) => ({
        id: d.id,
        name: d.name,
        type: d.type,
        value: d.value,
        minSpend: d.minSpend,
        productId: d.productId,
      }))}
      receiptConfig={{
        paperWidth: config.paperWidth,
        dividerStyle: config.dividerStyle,
        fontSize: config.fontSize,
        showLogo: config.showLogo,
        logoUrl: config.logoUrl,
        headerTitle: config.headerTitle,
        headerSubtitle: config.headerSubtitle,
        showBranchAddress: config.showBranchAddress,
        showBranchPhone: config.showBranchPhone,
        showInvoiceNo: config.showInvoiceNo,
        showCashier: config.showCashier,
        showCustomerWa: config.showCustomerWa,
        showPaymentMethod: config.showPaymentMethod,
        showItemCount: config.showItemCount,
        footerMessage: config.footerMessage,
        socialMedia: config.socialMedia,
        showQr: config.showQr,
        qrUrl: config.qrUrl,
      }}
    />
  );
}
