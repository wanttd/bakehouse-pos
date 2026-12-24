"use client";

import { useState } from "react";
import Link from "next/link";
import { LogOut, ShieldAlert, TriangleAlert } from "lucide-react";
import { logoutAction } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { formatDateTime } from "@/lib/format";

export function SignOutButton({
  userName,
  hasActiveShift,
  branchName,
  shiftOpenedAt,
  shiftCode,
  compact = false,
  full = false,
}: {
  userName: string;
  hasActiveShift?: boolean;
  branchName?: string | null;
  shiftOpenedAt?: Date | string | null;
  shiftCode?: string | null;
  compact?: boolean;
  full?: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={
          full
            ? "inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-stone-200 bg-white px-4 text-sm font-medium text-stone-600 hover:bg-stone-50 hover:text-stone-900"
            : "inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-xl px-2.5 text-sm font-medium text-stone-600 hover:bg-stone-100 hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2"
        }
        aria-label="Keluar dari akun"
      >
        <LogOut className="h-5 w-5 shrink-0" />
        {!compact ? <span>Keluar</span> : null}
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={hasActiveShift ? "Tidak Bisa Keluar / Sign Out" : "Keluar dari akun?"}
        description={
          hasActiveShift
            ? "Shift kasir masih berjalan."
            : `Yakin ingin keluar dari akun ${userName}?`
        }
      >
        {hasActiveShift ? (
          <div className="space-y-4">
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-3 text-sm text-rose-800">
              <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0" />
              <div className="min-w-0">
                <p className="font-semibold">Shift masih aktif - keluar diblokir</p>
                <p className="mt-1 leading-relaxed">
                  Kasir <b>{userName}</b> masih memiliki shift aktif di{" "}
                  <b>{branchName ?? "cabang aktif"}</b>
                  {shiftOpenedAt ? ` sejak ${formatDateTime(shiftOpenedAt)}` : ""}. Selesaikan{" "}
                  <b>Tutup Shift &amp; Stok Opname</b> terlebih dahulu sebelum keluar dari akun.
                </p>
                {shiftCode ? (
                  <p className="mt-1 font-mono text-[11px] text-rose-700">ID Shift: {shiftCode}</p>
                ) : null}
              </div>
            </div>
            <div className="grid gap-2">
              <Link
                href="/shift/close"
                onClick={() => setOpen(false)}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 text-sm font-medium text-white hover:bg-rose-700"
              >
                <ShieldAlert className="h-4 w-4 shrink-0" />
                Ke Halaman Tutup Shift
              </Link>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Tutup Pemberitahuan
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Batal
            </Button>
            <form action={logoutAction}>
              <Button type="submit" variant="danger" className="w-full sm:w-auto">
                <LogOut className="h-4 w-4 shrink-0" />
                Ya, Keluar
              </Button>
            </form>
          </div>
        )}
      </Modal>
    </>
  );
}
