"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Bell,
  LayoutDashboard,
  Package,
  PackageMinus,
  PackagePlus,
  ReceiptText,
  Settings,
  ShoppingCart,
  Store,
  UserCog,
  Users,
  Wallet,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { SignOutButton } from "./sign-out-button";

type NavItem = { href: string; label: string; icon: React.ComponentType<{ className?: string }> };

function navItems(role: string, hasShift: boolean): NavItem[] {
  if (role === "SUPER_ADMIN") {
    return [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/transactions", label: "Transaksi", icon: ReceiptText },
      { href: "/notifications", label: "Notifikasi", icon: Bell },
      { href: "/customers", label: "Customer", icon: Users },
      { href: "/stock", label: "Stok", icon: Package },
      { href: "/reports", label: "Laporan", icon: BarChart3 },
      { href: "/accounts", label: "Akun", icon: UserCog },
      { href: "/settings", label: "Pengaturan", icon: Settings },
    ];
  }

  if (!hasShift) {
    return [{ href: "/select-branch", label: "Cabang", icon: Store }];
  }

  return [
    { href: "/pos", label: "Kasir", icon: ShoppingCart },
    { href: "/stock", label: "Stok", icon: Package },
    { href: "/stock/transfer", label: "Masuk", icon: PackagePlus },
    { href: "/stock/usage", label: "Pakai", icon: PackageMinus },
    { href: "/transactions", label: "Transaksi", icon: ReceiptText },
    { href: "/reports", label: "Laporan", icon: BarChart3 },
    { href: "/shift/close", label: "Tutup", icon: Wallet },
  ];
}

export function SidebarNav({
  role,
  hasShift,
  userName,
  branchName,
  brandName,
  logoUrl,
  notificationCount = 0,
  shiftOpenedAt,
  shiftCode,
}: {
  role: string;
  hasShift: boolean;
  userName: string;
  branchName?: string | null;
  brandName: string;
  logoUrl: string | null;
  notificationCount?: number;
  shiftOpenedAt?: Date | string | null;
  shiftCode?: string | null;
}) {
  const pathname = usePathname();
  const items = navItems(role, hasShift);

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-col items-center gap-1 px-1 py-3 lg:flex-row lg:gap-2.5 lg:px-4 lg:py-5">
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logoUrl}
            alt={brandName}
            className="h-9 w-9 shrink-0 rounded-lg border border-stone-200 bg-white object-contain p-0.5 lg:h-10 lg:w-10 lg:rounded-xl"
          />
        ) : (
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-white lg:h-10 lg:w-10 lg:rounded-xl">
            <Store className="h-4 w-4 lg:h-5 lg:w-5" />
          </div>
        )}
        <div className="hidden min-w-0 lg:block">
          <p className="truncate text-sm font-bold text-stone-900">{brandName}</p>
          <p className="truncate text-xs text-stone-500">Point of Sale</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-1.5 py-1 lg:px-3 lg:py-2">
        {items.map((item) => {
          const base = item.href.split("?")[0];
          const active = pathname === base || pathname.startsWith(base + "/");
          const Icon = item.icon;
          const showBadge = item.href === "/notifications" && notificationCount > 0;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex min-h-[52px] w-full flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 py-1.5 text-[9px] font-medium leading-tight",
                "lg:h-11 lg:min-h-0 lg:flex-row lg:justify-start lg:gap-2.5 lg:px-3 lg:py-0 lg:text-sm",
                active
                  ? "bg-brand-50 text-brand-700"
                  : "text-stone-500 hover:bg-stone-100 hover:text-stone-700"
              )}
            >
              <span className="relative shrink-0">
                <Icon className="h-5 w-5 shrink-0" />
                {showBadge ? (
                  <span className="absolute -right-2 -top-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[9px] font-bold leading-none text-white">
                    {notificationCount > 99 ? "99+" : notificationCount}
                  </span>
                ) : null}
              </span>
              <span className="w-full truncate text-center lg:w-auto lg:text-left">
                {item.label}
              </span>
            </Link>
          );
        })}
      </nav>

      <div className="safe-bottom border-t border-stone-200 p-1.5 lg:hidden">
        <SignOutButton
          userName={userName}
          hasActiveShift={hasShift}
          branchName={branchName}
          shiftOpenedAt={shiftOpenedAt}
          shiftCode={shiftCode}
          compact
        />
      </div>

      <div className="safe-bottom hidden border-t border-stone-200 p-3 lg:block">
        <div className="mb-2 rounded-xl bg-stone-50 px-3 py-2">
          <p className="truncate text-sm font-semibold text-stone-900">{userName}</p>
          <p className="truncate text-xs text-stone-500">
            {branchName || (role === "SUPER_ADMIN" ? "Super Admin" : "Kasir")}
          </p>
        </div>
        <SignOutButton
          userName={userName}
          hasActiveShift={hasShift}
          branchName={branchName}
          shiftOpenedAt={shiftOpenedAt}
          shiftCode={shiftCode}
          full
        />
      </div>
    </div>
  );
}
