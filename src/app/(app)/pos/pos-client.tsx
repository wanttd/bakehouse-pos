"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Banknote,
  ChevronDown,
  ChevronUp,
  Minus,
  PackageOpen,
  Plus,
  QrCode,
  Search,
  ShoppingBag,
  Trash2,
  Wallet,
} from "lucide-react";
import { createSaleAction } from "@/app/actions/sale";
import { computeDiscountTotal, type DiscountLike, type ManualDiscount } from "@/lib/pricing";
import { formatRupiah, safeInt } from "@/lib/safe-number";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Alert, Badge } from "@/components/ui/card";
import { ReceiptModal } from "@/components/receipt/receipt-modal";
import type { ReceiptConfigData, ReceiptData } from "@/components/receipt/receipt-view";

export type PosProduct = {
  id: string;
  name: string;
  category: string;
  price: number;
  stock: number;
};

type CartLine = PosProduct & { qty: number; subtotal: number };

type Props = {
  branch: { id: string; name: string; address: string | null; phone: string | null };
  cashierName: string;
  shiftCode: string;
  products: PosProduct[];
  discounts: DiscountLike[];
  receiptConfig: ReceiptConfigData;
};

export function PosClient({ branch, cashierName, shiftCode, products, discounts, receiptConfig }: Props) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("Semua");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [discountId, setDiscountId] = useState("");
  const [useManual, setUseManual] = useState(false);
  const [manualType, setManualType] = useState<"PERCENT" | "NOMINAL">("PERCENT");
  const [manualValue, setManualValue] = useState("");
  const [cartVisible, setCartVisible] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [method, setMethod] = useState<"CASH" | "QRIS">("CASH");
  const [paid, setPaid] = useState("");
  const [qrisRef, setQrisRef] = useState("");
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState<(ReceiptData & { transactionId: string }) | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  const categories = useMemo(
    () => ["Semua", ...[...new Set(products.map((p) => p.category))]],
    [products]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter(
      (p) =>
        (category === "Semua" || p.category === category) &&
        (!q || p.name.toLowerCase().includes(q))
    );
  }, [products, query, category]);

  const lines: CartLine[] = useMemo(
    () =>
      Object.entries(cart)
        .map(([id, qty]) => {
          const product = products.find((p) => p.id === id);
          if (!product) return null;
          return { ...product, qty, subtotal: product.price * qty };
        })
        .filter((l): l is CartLine => Boolean(l)),
    [cart, products]
  );

  const subtotal = lines.reduce((acc, l) => acc + l.subtotal, 0);
  const selectedDiscount = discounts.find((d) => d.id === discountId) ?? null;
  const manual: ManualDiscount | null =
    useManual && manualValue !== ""
      ? { type: manualType, value: safeInt(manualValue) }
      : null;
  const discountTotal = computeDiscountTotal(
    subtotal,
    lines.map((l) => ({ productId: l.id, subtotal: l.subtotal })),
    useManual ? null : selectedDiscount,
    manual
  );
  const total = Math.max(0, subtotal - discountTotal);
  const totalQty = lines.reduce((acc, l) => acc + l.qty, 0);
  const paidNum = safeInt(paid);
  const change = method === "CASH" ? Math.max(0, paidNum - total) : 0;

  function addToCart(product: PosProduct) {
    if (product.stock <= 0) return;
    setCart((prev) => {
      const current = prev[product.id] ?? 0;
      if (current >= product.stock) return prev;
      return { ...prev, [product.id]: current + 1 };
    });
  }

  function decrement(id: string) {
    setCart((prev) => {
      const current = prev[id] ?? 0;
      if (current <= 1) {
        const next = { ...prev };
        delete next[id];
        return next;
      }
      return { ...prev, [id]: current - 1 };
    });
  }

  function clearCart() {
    setCart({});
    setDiscountId("");
    setUseManual(false);
    setManualValue("");
  }

  function submitSale() {
    setError("");
    startTransition(async () => {
      const res = await createSaleAction({
        items: lines.map((l) => ({ productId: l.id, qty: l.qty })),
        discountId: useManual ? null : discountId || null,
        manualDiscount: manual,
        paymentMethod: method,
        paidAmount: method === "CASH" ? paidNum : total,
        qrisRef: method === "QRIS" ? qrisRef : "",
      });

      if (!res.ok || !res.transactionId || !res.invoiceNo) {
        setError(res.error ?? "Transaksi gagal disimpan.");
        return;
      }

      setReceipt({
        transactionId: res.transactionId,
        invoiceNo: res.invoiceNo,
        createdAt: new Date(),
        branch,
        cashierName,
        customerWhatsapp: null,
        items: lines.map((l) => ({
          productName: l.name,
          qty: l.qty,
          unitPrice: l.price,
          subtotal: l.subtotal,
        })),
        subtotal,
        discountTotal,
        discountLabel: useManual
          ? manualType === "PERCENT"
            ? `Diskon ${manual?.value ?? 0}%`
            : `Diskon Rp ${(manual?.value ?? 0).toLocaleString("id-ID")}`
          : selectedDiscount?.name ?? null,
        total,
        paymentMethod: method,
        paidAmount: method === "CASH" ? paidNum : total,
        changeAmount: change,
        qrisRef: method === "QRIS" ? qrisRef : null,
      });
      setReceiptOpen(true);
      setPayOpen(false);
      clearCart();
      setCartVisible(false);
      setPaid("");
      setQrisRef("");
      router.refresh();
    });
  }

  const cartPanel = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-stone-100 pb-2">
        <p className="inline-flex min-w-0 items-center gap-2 text-sm font-semibold text-stone-900">
          <ShoppingBag className="h-4 w-4 shrink-0" />
          <span className="truncate">Keranjang</span>
          {totalQty > 0 ? (
            <Badge className="shrink-0 border-brand-200 bg-brand-50 text-brand-700">{totalQty} item</Badge>
          ) : null}
        </p>
        <div className="flex shrink-0 items-center gap-1">
          {lines.length > 0 && cartVisible ? (
            <button
              type="button"
              onClick={clearCart}
              aria-label="Kosongkan keranjang"
              className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
            >
              <Trash2 className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">Kosongkan</span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setCartVisible((visible) => !visible)}
            aria-label={cartVisible ? "Sembunyikan keranjang" : "Tampilkan keranjang"}
            className="inline-flex h-9 items-center gap-1 rounded-lg border border-stone-200 px-2 text-xs font-medium text-stone-600 hover:bg-stone-50"
          >
            {cartVisible ? (
              <ChevronUp className="h-4 w-4 shrink-0" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0" />
            )}
            <span className="hidden sm:inline">
              {cartVisible ? "Sembunyikan" : "Tampilkan"}
            </span>
          </button>
        </div>
      </div>

      {!cartVisible ? (
        <div className="flex items-center justify-between gap-2 py-2 text-sm">
          <span className="text-stone-500">{totalQty} item di keranjang</span>
          <span className="font-bold text-stone-900">{formatRupiah(total)}</span>
        </div>
      ) : null}

      <div className={cn("space-y-2 py-2", !cartVisible && "hidden")}>
        {lines.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-10 text-center text-sm text-stone-400">
            <ShoppingBag className="h-8 w-8" />
            Keranjang masih kosong
          </div>
        ) : (
          lines.map((line) => (
            <div key={line.id} className="rounded-xl border border-stone-100 p-2">
              <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-2">
                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm font-medium leading-snug text-stone-900">
                    {line.name}
                  </p>
                  <p className="text-xs text-stone-500">{formatRupiah(line.price)}</p>
                </div>
                <div className="flex items-center justify-between gap-2 sm:shrink-0 sm:justify-end">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => decrement(line.id)}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-50"
                      aria-label="Kurangi"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="w-7 text-center text-sm font-semibold">{line.qty}</span>
                    <button
                      type="button"
                      onClick={() => addToCart(line)}
                      disabled={line.qty >= line.stock}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-50 disabled:opacity-40"
                      aria-label="Tambah"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                  <p className="w-20 shrink-0 text-right text-sm font-semibold text-stone-900">
                    {formatRupiah(line.subtotal)}
                  </p>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      <div className={cn("space-y-2 border-t border-stone-100 pt-2", !cartVisible && "hidden")}>
        <select
          aria-label="Diskon / promo"
          value={useManual ? "__manual" : discountId}
          onChange={(e) => {
            const value = e.target.value;
            if (value === "__manual") {
              setUseManual(true);
              setDiscountId("");
            } else {
              setUseManual(false);
              setDiscountId(value);
            }
          }}
          className="h-10 w-full rounded-xl border border-stone-300 bg-white px-2 text-sm focus-visible:border-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
        >
          <option value="">Tanpa diskon / promo</option>
          {discounts.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name} ({d.type === "PERCENT" ? `${d.value}%` : formatRupiah(d.value)})
            </option>
          ))}
          <option value="__manual">Diskon manual…</option>
        </select>

        {useManual ? (
          <div className="flex gap-2">
            <select
              aria-label="Tipe diskon manual"
              value={manualType}
              onChange={(e) => setManualType(e.target.value as "PERCENT" | "NOMINAL")}
              className="h-10 w-20 rounded-xl border border-stone-300 bg-white px-2 text-sm focus-visible:border-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
            >
              <option value="PERCENT">%</option>
              <option value="NOMINAL">Rp</option>
            </select>
            <Input
              aria-label="Nilai diskon manual"
              inputMode="numeric"
              value={manualValue}
              onChange={(e) => setManualValue(e.target.value.replace(/\D/g, ""))}
              placeholder="0"
              className="h-10 flex-1"
            />
          </div>
        ) : null}

        <div className="space-y-1 text-sm">
          <div className="flex justify-between text-stone-500">
            <span>Subtotal</span>
            <span>{formatRupiah(subtotal)}</span>
          </div>
          <div className="flex justify-between text-stone-500">
            <span>Diskon</span>
            <span>-{formatRupiah(discountTotal)}</span>
          </div>
          <div className="flex justify-between text-base font-bold text-stone-900">
            <span>Grand Total</span>
            <span>{formatRupiah(total)}</span>
          </div>
        </div>

        <Button
          type="button"
          size="lg"
          className="w-full"
          disabled={lines.length === 0}
          onClick={() => {
            setError("");
            setPaid("");
            setPayOpen(true);
          }}
        >
          <Wallet className="h-5 w-5 shrink-0" />
          Bayar Sekarang
        </Button>
      </div>
    </div>
  );

  return (
    <div>
      <div className="mb-3 flex items-end justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-stone-900">Kasir</h1>
          <p className="text-xs text-stone-500">
            {branch.name} &middot; <span className="font-mono">{shiftCode}</span> &middot;{" "}
            {cashierName}
          </p>
        </div>
      </div>

      {products.every((p) => p.stock <= 0) ? (
        <div className="mb-3 flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-800 sm:flex-row sm:items-center sm:justify-between">
          <span className="inline-flex items-start gap-2">
            <PackageOpen className="mt-0.5 h-4 w-4 shrink-0" />
            Seluruh stok masih 0. Lakukan Transfer Stok Masuk sebelum berjualan.
          </span>
          <Link
            href="/stock/transfer"
            className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-3 font-medium text-white hover:bg-amber-700"
          >
            Transfer Stok Masuk
          </Link>
        </div>
      ) : null}

      <section className="mb-4 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
        {cartPanel}
      </section>

      <section className="min-w-0">
        <div className="sticky top-14 z-20 -mx-3 space-y-2 bg-[#f8fafc]/95 px-3 py-2 backdrop-blur sm:-mx-5 sm:px-5 lg:static lg:mx-0 lg:bg-transparent lg:px-0 lg:py-0">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 shrink-0 -translate-y-1/2 text-stone-400" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari produk…"
                className="pl-11"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {categories.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCategory(c)}
                  className={cn(
                    "inline-flex h-9 shrink-0 items-center rounded-full border px-3 text-xs font-medium",
                    category === c
                      ? "border-brand-600 bg-brand-600 text-white"
                      : "border-stone-200 bg-white text-stone-600"
                  )}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {filtered.map((product) => {
              const inCart = cart[product.id] ?? 0;
              const remaining = Math.max(0, product.stock - inCart);
              const soldOut = remaining <= 0;
              return (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => addToCart(product)}
                  disabled={soldOut}
                  className={cn(
                    "flex flex-col rounded-2xl border border-stone-200 bg-white p-3 text-left shadow-sm transition",
                    soldOut
                      ? "cursor-not-allowed opacity-60"
                      : "hover:border-brand-300 active:scale-[0.99]"
                  )}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="min-w-0 truncate text-[11px] text-stone-500">
                      {product.category}
                    </span>
                    <Badge
                      className={
                        soldOut
                          ? "shrink-0 border-rose-200 bg-rose-50 px-1.5 text-[10px] text-rose-700"
                          : "shrink-0 border-emerald-200 bg-emerald-50 px-1.5 text-[10px] text-emerald-700"
                      }
                    >
                      {soldOut ? "Stok habis" : `Stok: ${remaining}`}
                    </Badge>
                  </div>
                  <p className="mt-1 break-words text-[13px] font-semibold leading-snug text-stone-900 sm:text-sm">
                    {product.name}
                  </p>
                  {inCart > 0 ? (
                    <span className="mt-0.5 inline-flex w-fit items-center rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">
                      {inCart} di keranjang
                    </span>
                  ) : null}
                  <div className="mt-auto flex items-center justify-between gap-1 pt-2">
                    <span className="text-sm font-bold text-brand-700">
                      {formatRupiah(product.price)}
                    </span>
                    <span
                      className={cn(
                        "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white",
                        soldOut ? "bg-stone-300" : "bg-brand-600"
                      )}
                    >
                      <Plus className="h-4 w-4" />
                    </span>
                  </div>
                </button>
              );
            })}
            {filtered.length === 0 ? (
              <p className="col-span-full py-10 text-center text-sm text-stone-400">
                Produk tidak ditemukan.
              </p>
            ) : null}
          </div>
      </section>

      <Modal
        open={payOpen}
        onClose={() => setPayOpen(false)}
        title="Pembayaran"
        description={`Total ${formatRupiah(total)}`}
      >
        <div className="space-y-4">
          <div className="rounded-2xl bg-stone-900 px-4 py-3 text-white">
            <p className="text-xs text-stone-300">Grand Total (Nett, tanpa pajak)</p>
            <p className="text-2xl font-bold">{formatRupiah(total)}</p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setMethod("CASH")}
              className={cn(
                "inline-flex h-11 items-center justify-center gap-2 rounded-xl border text-sm font-medium",
                method === "CASH"
                  ? "border-brand-600 bg-brand-50 text-brand-700"
                  : "border-stone-200 bg-white text-stone-600"
              )}
            >
              <Banknote className="h-4 w-4 shrink-0" />
              Cash
            </button>
            <button
              type="button"
              onClick={() => setMethod("QRIS")}
              className={cn(
                "inline-flex h-11 items-center justify-center gap-2 rounded-xl border text-sm font-medium",
                method === "QRIS"
                  ? "border-brand-600 bg-brand-50 text-brand-700"
                  : "border-stone-200 bg-white text-stone-600"
              )}
            >
              <QrCode className="h-4 w-4 shrink-0" />
              QRIS
            </button>
          </div>

          {method === "CASH" ? (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-1.5">
                <button type="button" onClick={() => setPaid(String(total))} className="h-9 rounded-full border border-stone-200 bg-white px-3 text-xs font-medium text-stone-600 hover:bg-stone-50">
                  Uang Pas
                </button>
                {[50000, 100000, 200000].map((amount) => (
                  <button
                    key={amount}
                    type="button"
                    onClick={() => setPaid(String(amount))}
                    className="h-9 rounded-full border border-stone-200 bg-white px-3 text-xs font-medium text-stone-600 hover:bg-stone-50"
                  >
                    {formatRupiah(amount)}
                  </button>
                ))}
              </div>
              <Input
                inputMode="numeric"
                value={paid}
                onChange={(e) => setPaid(e.target.value.replace(/\D/g, ""))}
                placeholder="Uang diterima"
              />
              <div className="flex justify-between text-sm">
                <span className="text-stone-500">Kembalian</span>
                <span className="font-semibold text-emerald-700">{formatRupiah(change)}</span>
              </div>
              {paidNum > 0 && paidNum < total ? (
                <Alert tone="warning">Uang yang dibayarkan kurang dari total belanja.</Alert>
              ) : null}
            </div>
          ) : (
            <Input
              value={qrisRef}
              onChange={(e) => setQrisRef(e.target.value)}
              placeholder="No. Referensi / Approval QRIS (opsional)"
            />
          )}

          {error ? <Alert tone="error">{error}</Alert> : null}

          <Button
            type="button"
            size="lg"
            className="w-full"
            disabled={pending || (method === "CASH" && paidNum < total)}
            onClick={submitSale}
          >
            {pending ? "Menyimpan transaksi…" : "Konfirmasi Pembayaran"}
          </Button>
        </div>
      </Modal>

      {receipt ? (
        <ReceiptModal
          open={receiptOpen}
          onClose={() => setReceiptOpen(false)}
          config={receiptConfig}
          data={receipt}
          branchId={branch.id}
          transactionId={receipt.transactionId}
        />
      ) : null}
    </div>
  );
}
