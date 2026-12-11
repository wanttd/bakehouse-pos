"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Megaphone, Pencil, Plus } from "lucide-react";
import { saveDiscountAction, type SettingsState } from "@/app/actions/settings";
import { Button } from "@/components/ui/button";
import { Alert, Badge, Card } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { formatRupiah } from "@/lib/safe-number";
import type { DiscountData, ProductData } from "./settings-client";

export function DiscountSettings({
  discounts,
  products,
}: {
  discounts: DiscountData[];
  products: ProductData[];
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<DiscountData | "new" | null>(null);
  const [feedback, setFeedback] = useState<SettingsState>({});
  const [modalError, setModalError] = useState("");
  const [pending, startTransition] = useTransition();

  function submit(fd: FormData) {
    setModalError("");
    startTransition(async () => {
      const res = await saveDiscountAction({}, fd);
      if (res.ok) {
        setEditing(null);
        setFeedback(res);
        router.refresh();
      } else {
        setModalError(res.error ?? "Gagal menyimpan promo.");
      }
    });
  }

  const current = editing === "new" ? null : editing;

  return (
    <div className="space-y-3">
      {feedback.ok ? <Alert tone="success">{feedback.message}</Alert> : null}

      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-stone-500">{discounts.length} promo terdaftar</p>
        <Button type="button" size="sm" onClick={() => setEditing("new")}>
          <Plus className="h-4 w-4 shrink-0" />
          Tambah Promo
        </Button>
      </div>

      <div className="grid gap-2 md:grid-cols-2">
        {discounts.map((d) => (
          <Card key={d.id} className="flex items-start justify-between gap-2 p-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-stone-900">{d.name}</p>
              <p className="mt-0.5 text-sm font-bold text-brand-700">
                {d.type === "PERCENT" ? `${d.value}%` : formatRupiah(d.value)}
              </p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                <Badge className="border-stone-200 bg-stone-50 text-stone-600">
                  Min. {formatRupiah(d.minSpend)}
                </Badge>
                {d.productName ? (
                  <Badge className="border-sky-200 bg-sky-50 text-sky-700">{d.productName}</Badge>
                ) : (
                  <Badge className="border-stone-200 bg-stone-50 text-stone-500">Semua produk</Badge>
                )}
                <Badge
                  className={
                    d.isActive
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-stone-200 bg-stone-100 text-stone-500"
                  }
                >
                  {d.isActive ? "Aktif" : "Nonaktif"}
                </Badge>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setEditing(d)}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-50"
              aria-label="Edit promo"
            >
              <Pencil className="h-4 w-4" />
            </button>
          </Card>
        ))}
        {discounts.length === 0 ? (
          <p className="py-8 text-center text-sm text-stone-400 md:col-span-2">
            <Megaphone className="mx-auto mb-1 h-6 w-6" />
            Belum ada promo.
          </p>
        ) : null}
      </div>

      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={current ? "Edit Promo" : "Tambah Promo"}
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
            <Label htmlFor="discount-name">Nama Promo</Label>
            <Input id="discount-name" name="name" defaultValue={current?.name ?? ""} required />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label htmlFor="discount-type">Tipe</Label>
              <select
                id="discount-type"
                name="type"
                defaultValue={current?.type ?? "PERCENT"}
                className="h-11 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm"
              >
                <option value="PERCENT">Persentase (%)</option>
                <option value="NOMINAL">Nominal (Rp)</option>
              </select>
            </div>
            <div>
              <Label htmlFor="discount-value">Nilai</Label>
              <Input
                id="discount-value"
                name="value"
                type="number"
                inputMode="numeric"
                min={0}
                defaultValue={current?.value ?? 0}
                required
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label htmlFor="discount-min">Min. Belanja (Rp)</Label>
              <Input
                id="discount-min"
                name="minSpend"
                type="number"
                inputMode="numeric"
                min={0}
                defaultValue={current?.minSpend ?? 0}
              />
            </div>
            <div>
              <Label htmlFor="discount-product">Produk Spesifik (opsional)</Label>
              <select
                id="discount-product"
                name="productId"
                defaultValue={current?.productId ?? ""}
                className="h-11 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm"
              >
                <option value="">Semua produk</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm text-stone-700">
            <input
              type="checkbox"
              name="isActive"
              defaultChecked={current?.isActive ?? true}
              className="h-4 w-4"
            />
            Promo aktif
          </label>
          {modalError ? <Alert tone="error">{modalError}</Alert> : null}
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Menyimpan..." : "Simpan Promo"}
          </Button>
        </form>
      </Modal>
    </div>
  );
}
