import { requireAdmin } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { getStoreProfile } from "@/lib/settings";
import { SettingsClient } from "./settings-client";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const tabParam = typeof params.tab === "string" ? params.tab : "";

  const [branches, products, discounts, receiptConfig, profile] = await Promise.all([
    prisma.branch.findMany({ orderBy: { name: "asc" } }),
    prisma.product.findMany({ orderBy: [{ category: "asc" }, { name: "asc" }] }),
    prisma.discount.findMany({ include: { product: true }, orderBy: { name: "asc" } }),
    prisma.receiptConfig.findUnique({ where: { id: "global" } }),
    getStoreProfile(),
  ]);

  const config =
    receiptConfig ??
    (await prisma.receiptConfig.create({ data: { id: "global" } }));

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-bold text-stone-900">Pengaturan</h1>
        <p className="text-xs text-stone-500">
          Profil toko, struk, master produk & promo &middot; khusus Teddy
        </p>
      </div>

      <SettingsClient
        initialTab={tabParam === "receipt" || tabParam === "profile" ? tabParam : undefined}
        branches={branches.map((b) => ({
          id: b.id,
          name: b.name,
          code: b.code,
          address: b.address,
          phone: b.phone,
          isActive: b.isActive,
          isSelectable: b.isSelectable,
        }))}
        products={products.map((p) => ({
          id: p.id,
          name: p.name,
          category: p.category,
          price: p.price,
          isActive: p.isActive,
        }))}
        discounts={discounts.map((d) => ({
          id: d.id,
          name: d.name,
          type: d.type,
          value: d.value,
          minSpend: d.minSpend,
          productId: d.productId,
          productName: d.product?.name ?? null,
          isActive: d.isActive,
        }))}
        receipt={{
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
        profile={{
          brandName: profile.brandName,
          tagline: profile.tagline,
          address: profile.address,
          phone: profile.phone,
          socialMedia: profile.socialMedia,
          logoDataUrl: profile.logoDataUrl,
        }}
      />
    </div>
  );
}
