import Link from "next/link";
import { Download, Users } from "lucide-react";
import { requireAdmin } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { endOfWibDay, startOfWibDay, todayWibKey } from "@/lib/format";
import { formatRupiah } from "@/lib/safe-number";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { CustomerList } from "./customer-list";

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const branchId = typeof params.branchId === "string" ? params.branchId : "";
  const fromParam = typeof params.from === "string" ? params.from : null;
  const toParam = typeof params.to === "string" ? params.to : null;
  const from = fromParam ?? todayWibKey();
  const to = toParam ?? todayWibKey();
  const sort = typeof params.sort === "string" ? params.sort : "recent";

  const where = {
    ...(q ? { whatsapp: { contains: q.replace(/\D/g, "") } } : {}),
    ...(branchId ? { lastBranchId: branchId } : {}),
    ...(from || to
      ? {
          lastReceiptSentAt: {
            ...(from ? { gte: startOfWibDay(from) } : {}),
            ...(to ? { lte: endOfWibDay(to) } : {}),
          },
        }
      : {}),
  };

  const orderBy =
    sort === "spend"
      ? { totalSpend: "desc" as const }
      : sort === "tx"
        ? { totalTransactions: "desc" as const }
        : { lastReceiptSentAt: "desc" as const };

  const monthStart = new Date(`${todayWibKey().slice(0, 7)}-01T00:00:00+07:00`);

  const [customers, branches, totalCustomers, newThisMonth, repeatCustomers] =
    await Promise.all([
      prisma.customer.findMany({
        where,
        include: { lastBranch: true },
        orderBy,
        take: 300,
      }),
      prisma.branch.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
      prisma.customer.count(),
      prisma.customer.count({ where: { createdAt: { gte: monthStart } } }),
      prisma.customer.count({ where: { totalTransactions: { gte: 2 } } }),
    ]);

  const exportParams = new URLSearchParams();
  if (q) exportParams.set("q", q);
  if (branchId) exportParams.set("branchId", branchId);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-stone-900">Customer</h1>
          <p className="text-xs text-stone-500">
            Database nomor WhatsApp pelanggan penerima struk &middot; khusus Teddy
          </p>
        </div>
        <Link href={`/api/customers/export?${exportParams.toString()}`}>
          <Button type="button" size="sm" variant="outline">
            <Download className="h-4 w-4 shrink-0" />
            Export CSV
          </Button>
        </Link>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <Card className="p-3">
          <p className="text-[10px] uppercase tracking-wide text-stone-500">Total Unik</p>
          <p className="text-lg font-bold text-stone-900">{totalCustomers}</p>
        </Card>
        <Card className="p-3">
          <p className="text-[10px] uppercase tracking-wide text-stone-500">Baru Bulan Ini</p>
          <p className="text-lg font-bold text-brand-700">{newThisMonth}</p>
        </Card>
        <Card className="p-3">
          <p className="text-[10px] uppercase tracking-wide text-stone-500">Repeat Order</p>
          <p className="text-lg font-bold text-emerald-700">{repeatCustomers}</p>
        </Card>
      </div>

      <Card className="p-3">
        <form className="grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
          <Input name="q" defaultValue={q} placeholder="Cari nomor WhatsApp" className="lg:col-span-2" />
          <Select name="branchId" defaultValue={branchId} aria-label="Cabang">
            <option value="">Semua Cabang</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
          <div className="min-w-0 sm:col-span-2 lg:col-span-2">
            <Label className="text-xs text-stone-500">Periode Tanggal</Label>
            <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="min-w-0">
                <span className="mb-0.5 block text-[10px] font-medium uppercase tracking-wide text-stone-400">
                  Dari
                </span>
                <Input
                  type="date"
                  name="from"
                  defaultValue={from}
                  aria-label="Dari tanggal"
                  className="min-w-0 max-w-full"
                />
              </div>
              <div className="min-w-0">
                <span className="mb-0.5 block text-[10px] font-medium uppercase tracking-wide text-stone-400">
                  Sampai
                </span>
                <Input
                  type="date"
                  name="to"
                  defaultValue={to}
                  aria-label="Sampai tanggal"
                  className="min-w-0 max-w-full"
                />
              </div>
            </div>
          </div>
          <Select name="sort" defaultValue={sort} aria-label="Urutan">
            <option value="recent">Terbaru</option>
            <option value="spend">Belanja Terbanyak</option>
            <option value="tx">Transaksi Terbanyak</option>
          </Select>
          <div className="flex gap-2 sm:col-span-2 lg:col-span-6">
            <Button type="submit" size="sm">
              Terapkan Filter
            </Button>
            <Link
              href="/customers"
              className="inline-flex h-9 items-center rounded-xl px-3 text-sm text-stone-500 hover:bg-stone-100"
            >
              Reset
            </Link>
          </div>
        </form>
      </Card>

      {customers.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-12 text-center">
          <Users className="mx-auto h-8 w-8 text-stone-300" />
          <p className="mt-2 text-sm font-medium text-stone-600">Belum ada customer.</p>
          <p className="text-xs text-stone-400">
            Nomor WhatsApp otomatis tercatat saat struk dikirim dari menu transaksi.
          </p>
        </div>
      ) : (
        <CustomerList
          customers={customers.map((c) => ({
            id: c.id,
            whatsapp: c.whatsapp,
            lastBranchName: c.lastBranch?.name ?? null,
            totalTransactions: c.totalTransactions,
            totalSpend: c.totalSpend,
            lastProductName: c.lastProductName,
            lastReceiptSentAt: c.lastReceiptSentAt?.toISOString() ?? null,
          }))}
          summarySpend={customers.reduce((a, c) => a + c.totalSpend, 0)}
        />
      )}

      <p className="text-center text-xs text-stone-400">
        Menampilkan {customers.length} customer &middot; Total belanja terfilter{" "}
        {formatRupiah(customers.reduce((a, c) => a + c.totalSpend, 0))}
      </p>
    </div>
  );
}
