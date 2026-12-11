import { requireUser, getActiveShift } from "@/lib/access";
import { getStoreProfile } from "@/lib/settings";
import { prisma } from "@/lib/prisma";
import { getActiveBranchIds } from "@/lib/branches";
import { ROLE } from "@/lib/constants";
import { AppShell } from "@/components/layout/app-shell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const shift = user.role === "CASHIER" ? await getActiveShift(user.id) : null;
  const profile = await getStoreProfile();

  let notificationCount = 0;
  if (user.role === ROLE.SUPER_ADMIN) {
    const activeBranchIds = await getActiveBranchIds();
    const [pendingTx, pendingStock, pendingOpname] = await Promise.all([
      prisma.transaction.count({
        where: {
          status: { in: ["EDIT_PENDING", "VOID_PENDING"] },
          branchId: { in: activeBranchIds },
        },
      }),
      prisma.stockCorrectionRequest.count({
        where: { status: "PENDING", branchId: { in: activeBranchIds } },
      }),
      prisma.shift.count({
        where: { opnameStatus: "PENDING", branchId: { in: activeBranchIds } },
      }),
    ]);
    notificationCount = pendingTx + pendingStock + pendingOpname;
  }

  return (
    <AppShell
      user={user}
      activeShift={shift}
      brandName={profile.brandName}
      logoUrl={profile.logoDataUrl}
      notificationCount={notificationCount}
    >
      {children}
    </AppShell>
  );
}
