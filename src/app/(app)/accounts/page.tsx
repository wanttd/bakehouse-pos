import { requireAdmin } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { Card } from "@/components/ui/card";
import { AccountsClient } from "./accounts-client";

export default async function AccountsPage() {
  await requireAdmin();

  const [users, branches, activeShifts] = await Promise.all([
    prisma.user.findMany({ orderBy: { createdAt: "asc" }, include: { branch: true } }),
    prisma.branch.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    prisma.shift.findMany({
      where: { status: "ACTIVE" },
      include: { branch: true },
    }),
  ]);

  const shiftByUser = new Map(activeShifts.map((s) => [s.cashierId, s]));

  const rows = users.map((u) => ({
    id: u.id,
    name: u.name,
    username: u.username,
    role: u.role,
    isActive: u.isActive,
    isProtected: u.isProtected,
    branchId: u.branchId,
    branchName: u.branch?.name ?? null,
    activeShiftBranch: shiftByUser.get(u.id)?.branch.name ?? null,
    lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
    createdAt: u.createdAt.toISOString(),
  }));

  const stats = {
    total: users.length,
    active: users.filter((u) => u.isActive).length,
    admins: users.filter((u) => u.role === "SUPER_ADMIN").length,
    cashiers: users.filter((u) => u.role === "CASHIER").length,
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-bold text-stone-900">Account Management</h1>
        <p className="text-xs text-stone-500">
          Kelola akun, password, dan role pengguna POS &middot; khusus Teddy
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Card className="p-3">
          <p className="text-[10px] uppercase tracking-wide text-stone-500">Total User</p>
          <p className="text-lg font-bold">{stats.total}</p>
        </Card>
        <Card className="p-3">
          <p className="text-[10px] uppercase tracking-wide text-stone-500">Akun Aktif</p>
          <p className="text-lg font-bold text-emerald-700">{stats.active}</p>
        </Card>
        <Card className="p-3">
          <p className="text-[10px] uppercase tracking-wide text-stone-500">Super Admin</p>
          <p className="text-lg font-bold text-purple-700">{stats.admins}</p>
        </Card>
        <Card className="p-3">
          <p className="text-[10px] uppercase tracking-wide text-stone-500">Kasir</p>
          <p className="text-lg font-bold text-sky-700">{stats.cashiers}</p>
        </Card>
      </div>

      <AccountsClient
        users={rows}
        branches={branches.map((b) => ({ id: b.id, name: b.name }))}
      />
    </div>
  );
}
