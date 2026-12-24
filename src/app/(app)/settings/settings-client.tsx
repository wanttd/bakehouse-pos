"use client";

import { useState } from "react";
import { Croissant, Megaphone, Package, UserRound } from "lucide-react";
import { cn } from "@/lib/cn";
import { ReceiptSettings } from "./receipt-settings";
import { ProductSettings } from "./product-settings";
import { DiscountSettings } from "./discount-settings";
import { ProfileSettings, type ProfileData } from "./profile-settings";

export type BranchData = {
  id: string;
  name: string;
  code: string;
  address: string | null;
  phone: string | null;
  isActive: boolean;
  isSelectable: boolean;
};

export type ProductData = {
  id: string;
  name: string;
  category: string;
  price: number;
  isActive: boolean;
};

export type DiscountData = {
  id: string;
  name: string;
  type: string;
  value: number;
  minSpend: number;
  productId: string | null;
  productName: string | null;
  isActive: boolean;
};

export type ReceiptFormData = {
  paperWidth: number;
  dividerStyle: string;
  fontSize: string;
  showLogo: boolean;
  logoUrl: string | null;
  headerTitle: string;
  headerSubtitle: string | null;
  showBranchAddress: boolean;
  showBranchPhone: boolean;
  showInvoiceNo: boolean;
  showCashier: boolean;
  showCustomerWa: boolean;
  showPaymentMethod: boolean;
  showItemCount: boolean;
  footerMessage: string;
  socialMedia: string | null;
  showQr: boolean;
  qrUrl: string | null;
};

const TABS = [
  { id: "profile", label: "Profile", icon: UserRound },
  { id: "receipt", label: "Struk", icon: Croissant },
  { id: "products", label: "Produk", icon: Package },
  { id: "discounts", label: "Promo", icon: Megaphone },
] as const;

type TabId = (typeof TABS)[number]["id"];

export function SettingsClient({
  branches,
  products,
  discounts,
  receipt,
  profile,
  initialTab,
}: {
  branches: BranchData[];
  products: ProductData[];
  discounts: DiscountData[];
  receipt: ReceiptFormData;
  profile: ProfileData;
  initialTab?: TabId;
}) {
  const [tab, setTab] = useState<TabId>(initialTab ?? "profile");

  return (
    <div>
      <div className="grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap">
        {TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                "inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full border px-3 text-xs font-medium",
                tab === t.id
                  ? "border-brand-600 bg-brand-600 text-white"
                  : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {t.label}
            </button>
          );
        })}
      </div>

      <div className="mt-3">
        {tab === "profile" ? <ProfileSettings initial={profile} branches={branches} /> : null}
        {tab === "receipt" ? <ReceiptSettings initial={receipt} /> : null}
        {tab === "products" ? <ProductSettings products={products} /> : null}
        {tab === "discounts" ? (
          <DiscountSettings discounts={discounts} products={products} />
        ) : null}
      </div>
    </div>
  );
}
