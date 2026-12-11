"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Minus, PackageMinus, Plus, Save, Trash2 } from "lucide-react";
import { saveUsageAction, type StockState } from "@/app/actions/stock";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Alert, Badge } from "@/components/ui/card";
import { USAGE_CATEGORY, USAGE_LABEL } from "@/lib/constants";
import { cn } from "@/lib/cn";

type Product = { id: string; name: string; stock: number };
type Line = { productId: string; name: string; qty: number; stock: number };

export function UsageClient({
  products,
  nextInvoiceNo,
}: {
  products: Product[];
  nextInvoiceNo: string;
}) {
  const router = useRouter();
  const [productId, setProductId] = useState("");
  const [qty, setQty] = useState(1);
  const [lines, setLines] = useState<Line[]>([]);
  const [category, setCategory] = useState("");
  const [note, setNote] = useState("");
  const [state, setState] = useState<StockState>({});
  const [pending, startTransition] = useTransition();

  const available = products.filter((p) => p.stock > 0);
  const selected = available.find((p) => p.id === productId) ?? null;
  const alreadyInList = lines.find((l) => l.productId === productId)?.qty ?? 0;
  const remaining = selected ? selected.stock - alreadyInList : 0;

  function addLine() {
    if (!selected) {
      setState({ error: "Pilih produk terlebih dahulu." });
      return;
    }
    if (qty < 1 || qty > remaining) {
      setState({ error: `Kuantitas harus antara 1 dan ${Math.max(0, remaining)}.` });
      return;
    }
    setLines((prev) => {
      const existing = prev.find((l) => l.productId === selected.id);
      if (existing) {
        return prev.map((l) =>
          l.productId === selected.id ? { ...l, qty: l.qty + qty } : l
        );
      }
      return [...prev, { productId: selected.id, name: selected.name, qty, stock: selected.stock }];
    });
    setProductId("");
    setQty(1);
    setState({});
  }

  function submit() {
    setState({});
    if (lines.length === 0) {
      setState({ error: "Tambahkan minimal 1 produk." });
      return;
    }
    if (!category) {
      setState({ error: "Pilih kategori pemakaian." });
      return;
    }
    if (!note.trim()) {
      setState({ error: "Keterangan pemakaian wajib diisi." });
      return;
    }

    startTransition(async () => {
      const fd = new FormData();
      fd.set("category", category);
      fd.set("note", note);
      lines.forEach((line, index) => {
        fd.set(`item_${index}_productId`, line.productId);
        fd.set(`item_${index}_qty`, String(line.qty));
      });
      const res = await saveUsageAction({}, fd);
      setState(res);
      if (res.success) {
        setLines([]);
        setCategory("");
        setNote("");
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <Label htmlFor="usage-invoice" className="mb-0">
            No. Invoice Otomatis
          </Label>
          <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-700">
            OTOMATIS
          </span>
        </div>
        <Input
          id="usage-invoice"
          value={nextInvoiceNo}
          readOnly
          className="font-mono text-xs text-stone-600"
        />
      </div>

      <div>
        <Label htmlFor="usage-product">Tambah Produk</Label>
        <select
          id="usage-product"
          value={productId}
          onChange={(e) => {
            setProductId(e.target.value);
            setQty(1);
          }}
          className="h-11 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm"
        >
          <option value="">Pilih produk (stok &gt; 0)...</option>
          {available.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} - stok {p.stock}
            </option>
          ))}
        </select>

        <div className="mt-2 flex items-center gap-2">
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setQty((q) => Math.max(1, q - 1))}
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-stone-200 text-stone-600 hover:bg-stone-50"
              aria-label="Kurangi"
            >
              <Minus className="h-4 w-4" />
            </button>
            <div className="w-14 shrink-0">
              <Input
                inputMode="numeric"
                value={qty}
                onChange={(e) => {
                  const next = Number(e.target.value.replace(/\D/g, "")) || 1;
                  setQty(remaining > 0 ? Math.min(remaining, next) : next);
                }}
                className="h-11 px-1 text-center"
              />
            </div>
            <button
              type="button"
              onClick={() => setQty((q) => Math.min(Math.max(1, remaining), q + 1))}
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-stone-200 text-stone-600 hover:bg-stone-50"
              aria-label="Tambah"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
          <Button type="button" onClick={addLine} className="h-11 min-w-0 flex-1">
            Tambah Item
          </Button>
        </div>
        {selected ? (
          <p className="mt-1 text-xs text-stone-500">
            Sisa yang bisa dipakai: <Badge className="border-stone-200 bg-stone-50 text-stone-600">{Math.max(0, remaining)}</Badge>
          </p>
        ) : null}
        {available.length === 0 ? (
          <p className="mt-1 text-xs text-amber-700">
            Tidak ada produk dengan stok &gt; 0. Lakukan Transfer Stok Masuk dulu.
          </p>
        ) : null}
      </div>

      {lines.length > 0 ? (
        <ul className="space-y-1.5 rounded-xl border border-stone-100 p-2">
          {lines.map((line) => (
            <li key={line.productId} className="flex items-center justify-between gap-2 text-sm">
              <span className="min-w-0 truncate">{line.name}</span>
              <span className="flex shrink-0 items-center gap-2">
                <Badge className="border-amber-200 bg-amber-50 text-amber-700">-{line.qty}</Badge>
                <button
                  type="button"
                  onClick={() => setLines((prev) => prev.filter((l) => l.productId !== line.productId))}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50"
                  aria-label="Hapus item"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      <div>
        <Label>Kategori Pemakaian</Label>
        <div className="flex flex-wrap gap-1.5">
          {Object.values(USAGE_CATEGORY).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={cn(
                "inline-flex h-9 items-center rounded-full border px-2.5 text-[11px] font-medium",
                category === cat
                  ? "border-brand-600 bg-brand-600 text-white"
                  : "border-stone-200 bg-white text-stone-600"
              )}
            >
              {USAGE_LABEL[cat]}
            </button>
          ))}
        </div>
      </div>

      <div>
        <Label htmlFor="usage-note">Keterangan (wajib)</Label>
        <Textarea
          id="usage-note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Contoh: tester pelanggan di etalase depan"
          rows={2}
        />
      </div>

      {state.error ? <Alert tone="error">{state.error}</Alert> : null}
      {state.success ? <Alert tone="success">{state.success}</Alert> : null}

      <Button type="button" className="w-full" onClick={submit} disabled={pending}>
        <Save className="h-4 w-4 shrink-0" />
        {pending ? "Menyimpan..." : "Simpan Pemakaian"}
      </Button>

      {available.length === 0 ? (
        <p className="text-center text-xs text-stone-400">
          <PackageMinus className="mr-1 inline h-3.5 w-3.5" /> Pemakaian hanya untuk produk berstok.
        </p>
      ) : null}
    </div>
  );
}
