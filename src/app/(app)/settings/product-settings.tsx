"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Package, Pencil, Plus } from "lucide-react";
import { saveProductAction, type SettingsState } from "@/app/actions/settings";
import { Button } from "@/components/ui/button";
import { Alert, Badge, Card } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { formatRupiah } from "@/lib/safe-number";
import type { ProductData } from "./settings-client";

export function ProductSettings({ products }: { products: ProductData[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<ProductData | "new" | null>(null);
  const [feedback, setFeedback] = useState<SettingsState>({});
  const [modalError, setModalError] = useState("");
  const [pending, startTransition] = useTransition();

  function submit(fd: FormData) {
    setModalError("");
    startTransition(async () => {
      const res = await saveProductAction({}, fd);
      if (res.ok) {
        setEditing(null);
        setFeedback(res);
        router.refresh();
      } else {
        setModalError(res.error ?? "Gagal menyimpan produk.");
      }
    });
  }

  const current = editing === "new" ? null : editing;

  return (
    <div className="space-y-3">
      {feedback.ok ? <Alert tone="success">{feedback.message}</Alert> : null}

      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-stone-500">{products.length} produk terdaftar</p>
        <Button type="button" size="sm" onClick={() => setEditing("new")}>
          <Plus className="h-4 w-4 shrink-0" />
          Tambah Produk
        </Button>
      </div>

      <div className="grid gap-2 md:grid-cols-2">
        {products.map((p) => (
          <Card key={p.id} className="flex items-start justify-between gap-2 p-3">
            <div className="min-w-0">
              <p className="line-clamp-2 text-sm font-semibold leading-snug text-stone-900">{p.name}</p>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <Badge className="border-stone-200 bg-stone-50 text-stone-600">{p.category}</Badge>
                <Badge
                  className={
                    p.isActive
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-stone-200 bg-stone-100 text-stone-500"
                  }
                >
                  {p.isActive ? "Aktif" : "Nonaktif"}
                </Badge>
              </div>
              <p className="mt-1 text-sm font-bold text-brand-700">{formatRupiah(p.price)}</p>
            </div>
            <button
              type="button"
              onClick={() => setEditing(p)}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-50"
              aria-label="Edit produk"
            >
              <Pencil className="h-4 w-4" />
            </button>
          </Card>
        ))}
        {products.length === 0 ? (
          <p className="py-8 text-center text-sm text-stone-400 md:col-span-2">
            <Package className="mx-auto mb-1 h-6 w-6" />
            Belum ada produk.
          </p>
        ) : null}
      </div>

      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={current ? "Edit Produk" : "Tambah Produk"}
      >
        <form
          key={current?.id ?? "new"}
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            submit(new FormData(e.currentTarget));
          }}
        >
          <input type="hidden" name="id" value={current?.id ?? ""} />
          <div>
            <Label htmlFor="product-name">Nama Produk</Label>
            <Input id="product-name" name="name" defaultValue={current?.name ?? ""} required />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label htmlFor="product-category">Kategori</Label>
              <Input
                id="product-category"
                name="category"
                defaultValue={current?.category ?? "Sourdough"}
                placeholder="Sourdough / Salt Bread"
              />
            </div>
            <div>
              <Label htmlFor="product-price">Harga Jual (Rp)</Label>
              <Input
                id="product-price"
                name="price"
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                defaultValue={current?.price ?? 0}
                required
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm text-stone-700">
            <input
              type="checkbox"
              name="isActive"
              defaultChecked={current?.isActive ?? true}
              className="h-4 w-4"
            />
            Produk aktif (tampil di katalog kasir)
          </label>
          {modalError ? <Alert tone="error">{modalError}</Alert> : null}
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Menyimpan..." : "Simpan Produk"}
          </Button>
        </form>
      </Modal>
    </div>
  );
}
