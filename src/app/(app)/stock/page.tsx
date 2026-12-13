import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowRight, Boxes, PackageMinus, PackagePlus, ReceiptText, ShoppingCart, Wallet } from "lucide-react";
import { getActiveShift, getActiveShiftForBranch, requireUser } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { formatRupiah } from "@/lib/safe-number";
import { Badge, Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";

export default async function StockDashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const isAdmin = user.role === "SUPER_ADMIN";
  const params = await searchParams;

  let branchId = "";
  let shift: Awaited<ReturnType<typeof getActiveShift>> = null;
  let activeBranches: { id: string; name: string }[] = [];

  if (isAdmin) {
    activeBranches = await prisma.branch.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    });
    const requested = typeof params.branchId === "string" ? params.branchId : "";
    branchId = activeBranches.find((b) => b.id === requested)?.id ?? activeBranches[0]?.id ?? "";
  } else {
    shift = await getActiveShift(user.id);
    if (!shift) redirect("/select-branch");
    branchId = shift.branchId;
  }

  if (!branchId) {
    return (
      <div>
        <h1 className="text-lg font-bold text-stone-900">Stok</h1>
        <p className="mt-1 text-sm text-stone-500">
          Belum ada cabang aktif. Tambahkan cabang terlebih dahulu di menu Pengaturan.
        </p>
      </div>
    );
  }

  const branch = await prisma.branch.findUnique({ where: { id: branchId } });
  if (!branch) redirect(isAdmin ? "/stock" : "/select-branch");

  if (isAdmin) {
    shift = await getActiveShiftForBranch(branchId);
  }

  const [products, stocks, transfers, usages, soldItems] = await Promise.all([
    prisma.product.findMany({
      where: { isActive: true },
      orderBy: [{ category: "asc" }, { name: "asc" }],
    }),
    prisma.branchStock.findMany({ where: { branchId } }),
    shift
      ? prisma.stockTransfer.findMany({ where: { shiftId: shift.id }, include: { items: true } })
      : Promise.resolve([]),
    shift
      ? prisma.stockUsage.findMany({ where: { shiftId: shift.id }, select: { qty: true } })
      : Promise.resolve([]),
    shift
      ? prisma.transactionItem.findMany({
          where: { transaction: { shiftId: shift.id, status: { not: "VOIDED" } } },
          select: { productId: true, qty: true, subtotal: true },
        })
      : Promise.resolve([]),
  ]);

  const stockMap = new Map(stocks.map((s) => [s.productId, s.qty]));
  const rows = products.map((p) => {
    const stock = stockMap.get(p.id) ?? 0;
    return {
      id: p.id,
      name: p.name,
      category: p.category,
      price: p.price,
      stock,
      value: stock * p.price,
    };
  });

  const totalUnits = rows.reduce((a, r) => a + r.stock, 0);
  const totalValue = rows.reduce((a, r) => a + r.value, 0);
  const outOfStock = rows.filter((r) => r.stock <= 0).length;
  const lowStock = rows.filter((r) => r.stock > 0 && r.stock <= 5).length;

  const transferQty = transfers.reduce(
    (acc, t) => acc + t.items.reduce((a, i) => a + i.qty, 0),
    0
  );
  const usageQty = usages.reduce((acc, u) => acc + u.qty, 0);
  const soldQty = soldItems.reduce((acc, i) => acc + i.qty, 0);
  const soldValue = soldItems.reduce((acc, i) => acc + i.subtotal, 0);

  const categoryMap = new Map<string, { qty: number; value: number; items: number }>();
  for (const row of rows) {
    const prev = categoryMap.get(row.category) ?? { qty: 0, value: 0, items: 0 };
    prev.qty += row.stock;
    prev.value += row.value;
    prev.items += 1;
    categoryMap.set(row.category, prev);
  }
  const categoryRows = [...categoryMap.entries()].sort((a, b) => b[1].qty - a[1].qty);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-bold text-stone-900">Stok</h1>
        <p className="text-xs text-stone-500">
          {isAdmin
            ? `Ringkasan stok ${branch.name}${shift ? ` \u00b7 ${shift.shiftCode}` : " \u00b7 tidak ada shift aktif"}`
            : `${branch.name} \u00b7 ${shift?.shiftCode} \u00b7 ${shift?.cashier.name}`}
        </p>
        {isAdmin ? (
          <form className="mt-2 flex gap-2">
            <Select name="branchId" defaultValue={branchId} aria-label="Pilih cabang" className="flex-1">
              {activeBranches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
            <Button type="submit" size="md" className="shrink-0">
              Tampilkan
            </Button>
          </form>
        ) : null}
      </div>

      <section>
        <h2 className="mb-2 text-sm font-semibold text-stone-900">Ringkasan Stok</h2>
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          <Card className="p-3">
            <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-wide text-stone-500">
              <Boxes className="h-3.5 w-3.5 shrink-0" />
              Total Unit
            </p>
            <p className="mt-1 text-lg font-bold text-stone-900">{totalUnits} pcs</p>
            <p className="truncate text-[11px] text-stone-500">{rows.length} produk aktif</p>
          </Card>
          <Card className="p-3">
            <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-wide text-stone-500">
              <Wallet className="h-3.5 w-3.5 shrink-0" />
              Nilai Stok
            </p>
            <p className="mt-1 text-lg font-bold text-brand-700">{formatRupiah(totalValue)}</p>
            <p className="truncate text-[11px] text-stone-500">Harga jual &times; stok</p>
          </Card>
          <Card className="p-3">
            <p className="text-[10px] uppercase tracking-wide text-stone-500">Produk Habis</p>
            <p className="mt-1 text-lg font-bold text-rose-600">{outOfStock}</p>
            <p className="truncate text-[11px] text-stone-500">stok 0</p>
          </Card>
          <Card className="p-3">
            <p className="text-[10px] uppercase tracking-wide text-stone-500">Menipis</p>
            <p className="mt-1 text-lg font-bold text-amber-600">{lowStock}</p>
            <p className="truncate text-[11px] text-stone-500">sisa 1-5 pcs</p>
          </Card>
        </div>
      </section>

      <Card className="p-3">
        <p className="text-sm font-semibold text-stone-900">
          {shift ? "Pergerakan Shift Ini" : "Pergerakan Stok"}
        </p>
        {shift ? (
          <>
            <p className="text-[11px] text-stone-500">
              {shift.shiftCode} &middot; {shift.cashier.name}
            </p>
            <div className="mt-2 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-emerald-50 px-2 py-2">
                <p className="text-[10px] uppercase text-emerald-700">Transfer Masuk</p>
                <p className="text-base font-bold text-emerald-800">+{transferQty}</p>
                <p className="text-[10px] text-emerald-700/70">pcs</p>
              </div>
              <div className="rounded-xl bg-amber-50 px-2 py-2">
                <p className="text-[10px] uppercase text-amber-700">Pemakaian</p>
                <p className="text-base font-bold text-amber-800">-{usageQty}</p>
                <p className="text-[10px] text-amber-700/70">pcs</p>
              </div>
              <div className="rounded-xl bg-brand-50 px-2 py-2">
                <p className="text-[10px] uppercase text-brand-700">Terjual</p>
                <p className="text-base font-bold text-brand-800">{soldQty}</p>
                <p className="text-[10px] text-brand-700/70">{formatRupiah(soldValue)}</p>
              </div>
            </div>
          </>
        ) : (
          <p className="mt-1 text-xs text-stone-500">
            Tidak ada shift aktif di cabang ini. Pergerakan shift akan tampil saat kasir membuka shift.
          </p>
        )}

        <div className="mt-2 grid grid-cols-2 gap-2">
          {!isAdmin ? (
            <>
              <Link
                href="/stock/transfer"
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-stone-200 text-xs font-medium text-stone-700 hover:bg-stone-50"
              >
                <PackagePlus className="h-4 w-4 shrink-0" />
                Stok Masuk
              </Link>
              <Link
                href="/stock/usage"
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-stone-200 text-xs font-medium text-stone-700 hover:bg-stone-50"
              >
                <PackageMinus className="h-4 w-4 shrink-0" />
                Pemakaian
              </Link>
            </>
          ) : (
            <>
              <Link
                href={`/transactions?branchId=${branchId}`}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-stone-200 text-xs font-medium text-stone-700 hover:bg-stone-50"
              >
                <ReceiptText className="h-4 w-4 shrink-0" />
                Transaksi Cabang
              </Link>
              <Link
                href={`/reports?branchId=${branchId}`}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-stone-200 text-xs font-medium text-stone-700 hover:bg-stone-50"
              >
                <Boxes className="h-4 w-4 shrink-0" />
                Laporan Cabang
              </Link>
            </>
          )}
        </div>
      </Card>

      <section>
        <h2 className="mb-2 text-sm font-semibold text-stone-900">Stok per Kategori</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {categoryRows.map(([category, value]) => (
            <Card key={category} className="flex items-center justify-between gap-2 p-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-stone-900">{category}</p>
                <p className="text-[11px] text-stone-500">{value.items} produk</p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-sm font-bold text-stone-900">{value.qty} pcs</p>
                <p className="text-[11px] text-stone-500">{formatRupiah(value.value)}</p>
              </div>
            </Card>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-2 text-sm font-semibold text-stone-900">Daftar Stok Produk</h2>
        <Card className="divide-y divide-stone-100 overflow-hidden">
          {rows.map((row) => {
            const status = row.stock <= 0 ? "Habis" : row.stock <= 5 ? "Menipis" : "Tersedia";
            const badgeClass =
              row.stock <= 0
                ? "border-rose-200 bg-rose-50 text-rose-700"
                : row.stock <= 5
                  ? "border-amber-200 bg-amber-50 text-amber-700"
                  : "border-emerald-200 bg-emerald-50 text-emerald-700";
            return (
              <div key={row.id} className="flex items-center justify-between gap-2 px-3 py-2">
                <div className="min-w-0">
                  <p className="line-clamp-2 text-sm font-medium leading-snug text-stone-900">
                    {row.name}
                  </p>
                  <p className="text-[11px] text-stone-500">
                    {row.category} &middot; {formatRupiah(row.price)}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <Badge className={badgeClass}>
                    {row.stock} pcs &middot; {status}
                  </Badge>
                  <p className="mt-0.5 text-[11px] text-stone-500">{formatRupiah(row.value)}</p>
                </div>
              </div>
            );
          })}
          {rows.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-stone-400">Belum ada produk aktif.</p>
          ) : null}
        </Card>
      </section>

      <div className="flex justify-center pb-2">
        <Link
          href={isAdmin ? `/transactions?branchId=${branchId}` : "/pos"}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-brand-600 px-4 text-xs font-medium text-white hover:bg-brand-700"
        >
          {isAdmin ? <ReceiptText className="h-4 w-4 shrink-0" /> : <ShoppingCart className="h-4 w-4 shrink-0" />}
          {isAdmin ? "Lihat Transaksi Cabang" : "Buka Kasir"}
          <ArrowRight className="h-3.5 w-3.5 shrink-0" />
        </Link>
      </div>
    </div>
  );
}
