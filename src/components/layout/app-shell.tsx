import type { SessionUser } from "@/lib/session";
import { SidebarNav } from "@/components/layout/nav";
import { SignOutButton } from "@/components/layout/sign-out-button";

export function AppShell({
  user,
  activeShift,
  brandName,
  logoUrl,
  notificationCount = 0,
  children,
}: {
  user: SessionUser;
  activeShift: { branch: { name: string }; openedAt: Date; shiftCode: string | null } | null;
  brandName: string;
  logoUrl: string | null;
  notificationCount?: number;
  children: React.ReactNode;
}) {
  const hasShift = Boolean(activeShift);
  const branchName = activeShift?.branch.name ?? null;

  return (
    <div className="min-h-dvh lg:flex">
      {/* Left navigation rail (mobile) / sidebar (desktop) */}
      <aside className="safe-left fixed inset-y-0 left-0 z-40 w-[68px] shrink-0 border-r border-stone-200 bg-white sm:w-20 lg:sticky lg:top-0 lg:h-dvh lg:w-60">
        <SidebarNav
          role={user.role}
          hasShift={hasShift}
          userName={user.name}
          branchName={branchName}
          brandName={brandName}
          logoUrl={logoUrl}
          notificationCount={notificationCount}
          shiftOpenedAt={activeShift?.openedAt ?? null}
          shiftCode={activeShift?.shiftCode ?? null}
        />
      </aside>

      <div className="flex min-h-dvh min-w-0 flex-1 flex-col pl-[68px] sm:pl-20 lg:pl-0">
        <header className="safe-top sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-stone-200 bg-white/95 px-3 backdrop-blur">
          <div className="flex min-w-0 items-center gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold leading-tight text-stone-900">
                {branchName || (user.role === "SUPER_ADMIN" ? "Manajemen Pusat" : user.name)}
              </p>
              <p className="truncate text-[11px] leading-tight text-stone-500">
                {user.role === "SUPER_ADMIN" ? `@${user.username}` : user.name}
              </p>
            </div>
          </div>
          <SignOutButton
            userName={user.name}
            hasActiveShift={hasShift}
            branchName={branchName}
            shiftOpenedAt={activeShift?.openedAt ?? null}
            shiftCode={activeShift?.shiftCode ?? null}
          />
        </header>

        <main className="min-w-0 flex-1 px-3 pb-6 pt-4 sm:px-5 lg:px-8 lg:pb-10">
          {children}
        </main>
      </div>
    </div>
  );
}
