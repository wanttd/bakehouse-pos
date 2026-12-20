"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { MapPin, Pencil, Phone, Plus, Store, Trash2, TriangleAlert } from "lucide-react";
import { saveBranchAction, type SettingsState } from "@/app/actions/settings";
import { deleteBranchAction } from "@/app/actions/branch";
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
  const [deleteTarget, setDeleteTarget] = useState<BranchData | null>(null);
  const [confirmText, setConfirmText] = useState("");
  const [deleteError, setDeleteError] = useState("");

  function submitDelete() {
    if (!deleteTarget) return;
    setDeleteError("");
    startTransition(async () => {
      const res = await deleteBranchAction({
        branchId: deleteTarget.id,
        confirmText,
      });
      if (res.ok) {
        setDeleteTarget(null);
        setConfirmText("");
        setFeedback({ ok: true, message: res.message });
        router.refresh();
      } else {
        setDeleteError(res.error ?? "Gagal menghapus cabang.");
      }
    });
  }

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
              {!b.isSelectable ? (
                <Badge className="mt-1 border-amber-200 bg-amber-50 text-amber-700">
                  Disembunyikan dari pilihan shift
                </Badge>
              ) : null}
            </div>
            <div className="flex shrink-0 flex-col gap-1">
              <button
                type="button"
                onClick={() => setEditing(b)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-50"
                aria-label="Edit cabang"
              >
                <Pencil className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setDeleteTarget(b);
                  setConfirmText("");
                  setDeleteError("");
                }}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50"
                aria-label="Hapus cabang"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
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
          <label className="flex items-center gap-2 text-sm text-stone-700">
            <input
              type="checkbox"
              name="isSelectable"
              defaultChecked={current?.isSelectable ?? true}
              className="h-4 w-4"
            />
            Tampilkan di pilihan buka shift kasir
          </label>
          {modalError ? <Alert tone="error">{modalError}</Alert> : null}
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Menyimpan..." : "Simpan Cabang"}
          </Button>
        </form>
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Hapus Cabang Permanen?"
        description={deleteTarget?.name}
      >
        <div className="space-y-3">
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-800">
            <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0" />
            <div className="min-w-0">
              <p className="font-semibold">Tindakan ini tidak dapat dibatalkan.</p>
              <p className="mt-1 text-xs leading-relaxed">
                Seluruh data cabang <b>{deleteTarget?.name}</b> ({deleteTarget?.code}) akan
                dihapus permanen: shift &amp; laporan, transaksi, riwayat transfer masuk &amp;
                pemakaian barang, stok opname, pengajuan koreksi, voucher, dan stok cabang. Akun
                user tidak dihapus (cabang default-nya dikosongkan). Cabang yang masih memiliki
                shift aktif tidak dapat dihapus.
              </p>
            </div>
          </div>

          <div>
            <Label htmlFor="confirm-delete-branch">
              Ketik kode cabang <b>{deleteTarget?.code}</b> untuk konfirmasi
            </Label>
            <Input
              id="confirm-delete-branch"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder={deleteTarget?.code}
              autoComplete="off"
            />
          </div>

          {deleteError ? <Alert tone="error">{deleteError}</Alert> : null}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)}>
              Batal
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={submitDelete}
              disabled={
                pending ||
                !deleteTarget ||
                confirmText.trim().toUpperCase() !== deleteTarget.code.toUpperCase()
              }
            >
              <Trash2 className="h-4 w-4" />
              Hapus Cabang Permanen
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
