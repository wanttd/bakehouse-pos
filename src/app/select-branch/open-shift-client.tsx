"use client";

import { useActionState, useState } from "react";
import { MapPin, Phone, Play, Store, TriangleAlert } from "lucide-react";
import { openShiftAction, type ShiftState } from "@/app/actions/shift";
import { Button } from "@/components/ui/button";
import { Alert, Badge, Card } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";

type Branch = {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  busyBy: string | null;
};

const initial: ShiftState = {};

export function OpenShiftClient({ branches }: { branches: Branch[] }) {
  const [selected, setSelected] = useState<Branch | null>(null);
  const [state, action, pending] = useActionState(openShiftAction, initial);

  return (
    <>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {branches.map((branch) => (
          <Card key={branch.id} className="flex flex-col gap-3 p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <Store className="h-5 w-5 shrink-0 text-brand-600" />
                <p className="truncate font-semibold text-stone-900">{branch.name}</p>
              </div>
              {branch.busyBy ? (
                <Badge className="border-amber-200 bg-amber-100 text-amber-800">
                  Shift aktif
                </Badge>
              ) : (
                <Badge className="border-emerald-200 bg-emerald-100 text-emerald-800">
                  Tersedia
                </Badge>
              )}
            </div>
            <div className="space-y-1 text-sm text-stone-500">
              <p className="flex items-start gap-1.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="line-clamp-2">{branch.address || "Alamat belum diatur"}</span>
              </p>
              <p className="flex items-center gap-1.5">
                <Phone className="h-4 w-4 shrink-0" />
                <span className="truncate">{branch.phone || "-"}</span>
              </p>
            </div>
            {branch.busyBy ? (
              <p className="text-xs text-amber-700">
                Sedang dipakai shift aktif oleh {branch.busyBy}.
              </p>
            ) : null}
            <Button
              type="button"
              className="mt-auto w-full"
              disabled={Boolean(branch.busyBy)}
              onClick={() => setSelected(branch)}
            >
              <Play className="h-4 w-4 shrink-0" />
              Buka Shift di Cabang Ini
            </Button>
          </Card>
        ))}
        {branches.length === 0 ? (
          <Alert tone="warning">
            Belum ada cabang aktif. Hubungi Super Admin untuk menambahkan cabang.
          </Alert>
        ) : null}
      </div>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={`Buka Shift - ${selected?.name ?? ""}`}
        description="Masukkan modal awal uang di laci kasir."
      >
        <form action={action} className="space-y-4">
          <input type="hidden" name="branchId" value={selected?.id ?? ""} />
          {state.error ? <Alert tone="error">{state.error}</Alert> : null}
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-800">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              Saat shift dibuka, stok seluruh produk di cabang ini di-reset ke <b>0</b>. Lakukan
              Transfer Stok Masuk sebelum berjualan.
            </p>
          </div>
          <div>
            <Label htmlFor="openingCash">Modal Awal Laci (Rp)</Label>
            <Input
              id="openingCash"
              name="openingCash"
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              defaultValue={0}
              placeholder="0"
              required
            />
          </div>
          <Button type="submit" size="lg" className="w-full" disabled={pending}>
            <Play className="h-5 w-5 shrink-0" />
            {pending ? "Membuka shift..." : "Konfirmasi Buka Shift"}
          </Button>
        </form>
      </Modal>
    </>
  );
}
