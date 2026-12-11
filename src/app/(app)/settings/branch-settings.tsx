"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { MapPin, Pencil, Phone, Plus, Store } from "lucide-react";
import { saveBranchAction, type SettingsState } from "@/app/actions/settings";
import { Button } from "@/components/ui/button";
import { Alert, Badge, Card } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import type { BranchData } from "./settings-client";

export function BranchSettings({ branches }: { branches: BranchData[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<BranchData | "new" | null>(null);
  const [feedback, setFeedback] = useState<SettingsState>({});
  const [modalError, setModalError] = useState("");
  const [pending, startTransition] = useTransition();

  function submit(fd: FormData) {
    setModalError("");
    startTransition(async () => {
      const res = await saveBranchAction({}, fd);
      if (res.ok) {
        setEditing(null);
        setFeedback(res);
        router.refresh();
      } else {
        setModalError(res.error ?? "Gagal menyimpan cabang.");
      }
    });
  }

  const current = editing === "new" ? null : editing;

  return (
    <div className="space-y-3">
      {feedback.ok ? <Alert tone="success">{feedback.message}</Alert> : null}

      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-stone-500">{branches.length} cabang terdaftar</p>
        <Button type="button" size="sm" onClick={() => setEditing("new")}>
          <Plus className="h-4 w-4 shrink-0" />
          Tambah Cabang
        </Button>
      </div>

      <div className="grid gap-2 md:grid-cols-2">
        {branches.map((b) => (
          <Card key={b.id} className="flex items-start justify-between gap-2 p-3">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 truncate text-sm font-semibold text-stone-900">
                <Store className="h-4 w-4 shrink-0 text-brand-600" />
                <span className="truncate">{b.name}</span>
              </p>
              <p className="mt-0.5 text-xs text-stone-500">Kode: {b.code}</p>
              <p className="mt-1 flex items-start gap-1 text-xs text-stone-500">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span className="line-clamp-2">{b.address || "-"}</span>
              </p>
              <p className="flex items-center gap-1 text-xs text-stone-500">
                <Phone className="h-3.5 w-3.5 shrink-0" />
                {b.phone || "-"}
              </p>
              <Badge
                className={
                  b.isActive
                    ? "mt-1 border-emerald-200 bg-emerald-50 text-emerald-700"
                    : "mt-1 border-stone-200 bg-stone-100 text-stone-500"
                }
              >
                {b.isActive ? "Aktif" : "Nonaktif"}
              </Badge>
            </div>
            <button
              type="button"
              onClick={() => setEditing(b)}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-50"
              aria-label="Edit cabang"
            >
              <Pencil className="h-4 w-4" />
            </button>
          </Card>
        ))}
      </div>

      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={current ? "Edit Cabang" : "Tambah Cabang"}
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
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label htmlFor="branch-name">Nama Cabang</Label>
              <Input id="branch-name" name="name" defaultValue={current?.name ?? ""} required />
            </div>
            <div>
              <Label htmlFor="branch-code">Kode Cabang</Label>
              <Input
                id="branch-code"
                name="code"
                defaultValue={current?.code ?? ""}
                placeholder="MLG-SH"
                required
              />
            </div>
          </div>
          <div>
            <Label htmlFor="branch-address">Alamat</Label>
            <Input id="branch-address" name="address" defaultValue={current?.address ?? ""} />
          </div>
          <div>
            <Label htmlFor="branch-phone">No. Telepon</Label>
            <Input id="branch-phone" name="phone" defaultValue={current?.phone ?? ""} />
          </div>
          <label className="flex items-center gap-2 text-sm text-stone-700">
            <input
              type="checkbox"
              name="isActive"
              defaultChecked={current?.isActive ?? true}
              className="h-4 w-4"
            />
            Cabang aktif
          </label>
          {modalError ? <Alert tone="error">{modalError}</Alert> : null}
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Menyimpan..." : "Simpan Cabang"}
          </Button>
        </form>
      </Modal>
    </div>
  );
}
