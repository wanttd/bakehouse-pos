import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  ReceiptText,
  ShieldAlert,
  Store,
  Users,
  Wallet,
} from "lucide-react";
import { requireAdmin } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { getActiveBranchIds } from "@/lib/branches";
import { endOfWibDay, formatDateTime, formatTime, startOfWibDay, todayWibKey } from "@/lib/format";
import { formatRupiah } from "@/lib/safe-number";
import { Badge, Card } from "@/components/ui/card";

export default async function DashboardPage() {
  const admin = await requireAdmin();
  const today = todayWibKey();
  const dateWhere = { gte: startOfWibDay(today), lte: endOfWibDay(today) };
  const activeBranchIds = await getActiveBranchIds();

  const [todayTx, activeShifts, pendingCount, customers, branches, recentTx] =
    await Promise.all([
      prisma.transaction.findMany({
        where: {
          createdAt: dateWhere,
          status: { not: "VOIDED" },
          branchId: { in: activeBranchIds },
        },
        select: { total: true, branchId: true },
      }),
      prisma.shift.findMany({
        where: { status: "ACTIVE", branchId: { in: activeBranchIds } },
        include: { branch: true, cashier: true },
        orderBy: { openedAt: "asc" },
      }),
      prisma.transaction.count({
        where: {
          status: { in: ["EDIT_PENDING", "VOID_PENDING"] },
          branchId: { in: activeBranchIds },
        },
      }),
      prisma.customer.count(),
      prisma.branch.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
      prisma.transaction.findMany({
        where: { branchId: { in: activeBranchIds } },
        include: { branch: true, cashier: true },
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
    ]);

  const todayNet = todayTx.reduce((a, t) => a + t.total, 0);
  const salesByBranch = new Map<string, number>();
  for (const t of todayTx) {
    salesByBranch.set(t.branchId, (salesByBranch.get(t.branchId) ?? 0) + t.total);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-stone-900">Dashboard Manajemen Pusat</h1>
          <p className="text-xs text-stone-500">
            Selamat datang, {admin.name} &middot; {today}
          </p>
        </div>
        {pendingCount > 0 ? (
          <Link
            href="/transactions?status=EDIT_PENDING"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 text-xs font-medium text-amber-800"
          >
            <ShieldAlert className="h-4 w-4 shrink-0" />
            {pendingCount} pengajuan menunggu
          </Link>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <KpiCard
          icon={<Wallet className="h-4 w-4" />}
          label="Omset Hari Ini"
          value={formatRupiah(todayNet)}
          hint={`${todayTx.length} transaksi valid`}
          accent
        />
        <KpiCard
          icon={<Store className="h-4 w-4" />}
          label="Shift Aktif"
          value={`${activeShifts.length}`}
          hint={`${branches.length} cabang aktif`}
        />
        <KpiCard
          icon={<ShieldAlert className="h-4 w-4" />}
          label="Menunggu Persetujuan"
          value={`${pendingCount}`}
          hint="Edit / pembatalan transaksi"
        />
        <KpiCard
          icon={<Users className="h-4 w-4" />}
          label="Total Customer"
          value={`${customers}`}
          hint="Nomor WhatsApp terdaftar"
        />
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Card className="p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-stone-900">Shift Sedang Aktif</p>
            <Link href="/transactions" className="text-xs font-medium text-brand-600 hover:underline">
              Lihat semua
            </Link>
          </div>
          {activeShifts.length === 0 ? (
            <p className="py-4 text-center text-sm text-stone-400">Tidak ada shift aktif saat ini.</p>
          ) : (
            <ul className="divide-y divide-stone-100">
              {activeShifts.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-stone-900">{s.branch.name}</p>
                    <p className="truncate text-xs text-stone-500">
                      {s.cashier.name} &middot; buka {formatTime(s.openedAt)}
                    </p>
                  </div>
                  <Badge className="shrink-0 border-emerald-200 bg-emerald-50 text-emerald-700">
                    Aktif
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-stone-900">Omset per Cabang (Hari Ini)</p>
            <BarChart3 className="h-4 w-4 text-stone-400" />
          </div>
          {branches.length === 0 ? (
            <p className="py-4 text-center text-sm text-stone-400">
              Belum ada cabang. Tambahkan di menu Pengaturan.
            </p>
          ) : (
            <ul className="space-y-2">
              {branches.map((b) => {
                const value = salesByBranch.get(b.id) ?? 0;
                const max = Math.max(1, ...[...salesByBranch.values()]);
                return (
                  <li key={b.id}>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate text-stone-600">{b.name}</span>
                      <span className="shrink-0 font-semibold text-stone-900">{formatRupiah(value)}</span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-stone-100">
                      <div
                        className="h-full rounded-full bg-brand-500"
                        style={{ width: `${Math.min(100, (value / max) * 100)}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <Card className="p-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-sm font-semibold text-stone-900">Transaksi Terbaru</p>
          <Link href="/transactions" className="text-xs font-medium text-brand-600 hover:underline">
            Tab Transaksi
          </Link>
        </div>
        {recentTx.length === 0 ? (
          <p className="py-4 text-center text-sm text-stone-400">Belum ada transaksi.</p>
        ) : (
          <ul className="divide-y divide-stone-100">
            {recentTx.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-2 py-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-stone-900">{t.invoiceNo}</p>
                  <p className="truncate text-xs text-stone-500">
                    {t.branch.name} &middot; {t.cashier.name} &middot; {formatDateTime(t.createdAt)}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-sm font-semibold">{formatRupiah(t.total)}</p>
                  <p className="text-[10px] uppercase text-stone-400">{t.paymentMethod}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <QuickLink href="/transactions" icon={<ReceiptText className="h-4 w-4" />} label="Transaksi" />
        <QuickLink href="/customers" icon={<Users className="h-4 w-4" />} label="Customer" />
        <QuickLink href="/accounts" icon={<ShieldAlert className="h-4 w-4" />} label="Akun" />
        <QuickLink href="/settings" icon={<Store className="h-4 w-4" />} label="Pengaturan" />
      </div>
    </div>
  );
}

function KpiCard({
  icon,
  label,
  value,
  hint,
  accent = false,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  hint: string;
  accent?: boolean;
}) {
  return (
    <Card className={`p-3 ${accent ? "border-brand-200 bg-brand-50/60" : ""}`}>
      <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-wide text-stone-500">
        <span className={accent ? "text-brand-600" : "text-stone-400"}>{icon}</span>
        {label}
      </p>
      <p className={`mt-1 text-lg font-bold ${accent ? "text-brand-700" : "text-stone-900"}`}>{value}</p>
      <p className="truncate text-[11px] text-stone-500">{hint}</p>
    </Card>
  );
}

function QuickLink({ href, icon, label }: { href: string; icon: React.ReactNode; label: string }) {
  return (
    <Link
      href={href}
      className="inline-flex h-11 items-center justify-between gap-2 rounded-xl border border-stone-200 bg-white px-3 text-sm font-medium text-stone-700 hover:border-brand-300"
    >
      <span className="inline-flex items-center gap-2">
        <span className="text-brand-600">{icon}</span>
        {label}
      </span>
      <ArrowRight className="h-4 w-4 shrink-0 text-stone-300" />
    </Link>
  );
}
