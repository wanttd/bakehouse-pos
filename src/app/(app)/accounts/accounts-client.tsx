"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Eye,
  EyeOff,
  KeyRound,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  UserCheck,
  UserX,
} from "lucide-react";
import {
  createUserAction,
  rejectUserAction,
  resetPasswordAction,
  toggleUserActiveAction,
  updateUserAction,
} from "@/app/actions/account";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { Alert, Badge, Card } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import { formatDate, formatDateTime } from "@/lib/format";

type UserRow = {
  id: string;
  name: string;
  username: string;
  role: string;
  isActive: boolean;
  isProtected: boolean;
  branchId: string | null;
  branchName: string | null;
  activeShiftBranch: string | null;
  lastLoginAt: string | null;
  createdAt: string;
};

type Branch = { id: string; name: string };

export function AccountsClient({ users, branches }: { users: UserRow[]; branches: Branch[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [editUser, setEditUser] = useState<UserRow | null>(null);
  const [resetUser, setResetUser] = useState<UserRow | null>(null);
  const [rejectTarget, setRejectTarget] = useState<UserRow | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter(
      (u) =>
        (!q || u.name.toLowerCase().includes(q) || u.username.toLowerCase().includes(q)) &&
        (!roleFilter || u.role === roleFilter) &&
        (!statusFilter ||
          (statusFilter === "ACTIVE" ? u.isActive : !u.isActive))
    );
  }, [users, query, roleFilter, statusFilter]);

  function run(fn: () => Promise<{ ok: boolean; error?: string; message?: string }>, onOk?: () => void) {
    startTransition(async () => {
      const res = await fn();
      if (res.ok) {
        setMessage({ tone: "success", text: res.message ?? "Berhasil." });
        onOk?.();
        router.refresh();
      } else {
        setMessage({ tone: "error", text: res.error ?? "Gagal." });
      }
    });
  }

  return (
    <div className="space-y-3">
      {message ? <Alert tone={message.tone}>{message.text}</Alert> : null}

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 shrink-0 -translate-y-1/2 text-stone-400" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama / username..."
            className="pl-11"
          />
        </div>
        <Select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="sm:w-40">
          <option value="">Semua Role</option>
          <option value="SUPER_ADMIN">Super Admin</option>
          <option value="CASHIER">Kasir</option>
        </Select>
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="sm:w-36">
          <option value="">Semua Status</option>
          <option value="ACTIVE">Aktif</option>
          <option value="INACTIVE">Nonaktif</option>
        </Select>
        <Button type="button" onClick={() => { setCreateOpen(true); setShowPassword(false); }}>
          <Plus className="h-4 w-4 shrink-0" />
          Tambah Akun
        </Button>
      </div>

      <div className="grid gap-2 md:grid-cols-2">
        {filtered.map((user) => (
          <Card key={user.id} className="p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-stone-900">{user.name}</p>
                <p className="truncate text-xs text-stone-500">@{user.username}</p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <Badge
                  className={
                    user.role === "SUPER_ADMIN"
                      ? "border-purple-200 bg-purple-100 text-purple-800"
                      : "border-sky-200 bg-sky-100 text-sky-800"
                  }
                >
                  {user.role === "SUPER_ADMIN" ? "Super Admin" : "Kasir"}
                </Badge>
                <Badge
                  className={
                    user.isActive
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : user.lastLoginAt
                        ? "border-stone-200 bg-stone-100 text-stone-500"
                        : "border-amber-200 bg-amber-50 text-amber-700"
                  }
                >
                  {user.isActive
                    ? "Aktif"
                    : user.lastLoginAt
                      ? "Nonaktif"
                      : "Menunggu Persetujuan"}
                </Badge>
              </div>
            </div>

            <div className="mt-1.5 space-y-0.5 text-xs text-stone-500">
              <p className="truncate">
                Cabang default: <b className="text-stone-700">{user.branchName ?? "-"}</b>
              </p>
              <p className={user.activeShiftBranch ? "text-amber-700" : ""}>
                {user.activeShiftBranch
                  ? `Sedang shift di ${user.activeShiftBranch}`
                  : "Offline / tidak ada shift"}
              </p>
              <p>Terakhir login: {user.lastLoginAt ? formatDateTime(user.lastLoginAt) : "belum pernah"}</p>
              <p>Dibuat {formatDate(user.createdAt)}</p>
            </div>

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => { setEditUser(user); setShowPassword(false); }}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-stone-200 px-2.5 text-xs font-medium text-stone-600 hover:bg-stone-50"
              >
                <Pencil className="h-3.5 w-3.5 shrink-0" />
                Edit Profil & Role
              </button>
              <button
                type="button"
                onClick={() => { setResetUser(user); setShowPassword(false); }}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-stone-200 px-2.5 text-xs font-medium text-stone-600 hover:bg-stone-50"
              >
                <KeyRound className="h-3.5 w-3.5 shrink-0" />
                Reset Password
              </button>
              <button
                type="button"
                disabled={pending || (user.isProtected && user.isActive)}
                onClick={() => run(() => toggleUserActiveAction(user.id))}
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium disabled:opacity-40 ${
                  user.isActive
                    ? "border-rose-200 text-rose-700 hover:bg-rose-50"
                    : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                }`}
              >
                {user.isActive ? (
                  <UserX className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <UserCheck className="h-3.5 w-3.5 shrink-0" />
                )}
                {user.isActive ? "Nonaktifkan" : user.lastLoginAt ? "Aktifkan" : "Setujui"}
              </button>
              {!user.isActive && !user.lastLoginAt && !user.isProtected ? (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => setRejectTarget(user)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-rose-200 px-2.5 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-40"
                >
                  <UserX className="h-3.5 w-3.5 shrink-0" />
                  Tolak
                </button>
              ) : null}
              {user.isProtected ? (
                <Badge className="border-amber-200 bg-amber-50 text-amber-700">
                  <ShieldCheck className="h-3 w-3" />
                  Akun utama
                </Badge>
              ) : null}
            </div>
          </Card>
        ))}
        {filtered.length === 0 ? (
          <p className="py-8 text-center text-sm text-stone-400 md:col-span-2">
            Tidak ada user yang cocok.
          </p>
        ) : null}
      </div>

      {/* Create */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Tambah Akun Pengguna" size="md">
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            run(
              () =>
                createUserAction({
                  name: String(fd.get("name") ?? ""),
                  username: String(fd.get("username") ?? ""),
                  password: String(fd.get("password") ?? ""),
                  role: String(fd.get("role") ?? "CASHIER"),
                  branchId: String(fd.get("branchId") ?? ""),
                  isActive: fd.get("isActive") === "on",
                }),
              () => setCreateOpen(false)
            );
          }}
        >
          <div>
            <Label htmlFor="new-name">Nama Lengkap</Label>
            <Input id="new-name" name="name" required />
          </div>
          <div>
            <Label htmlFor="new-username">Username</Label>
            <Input id="new-username" name="username" required />
          </div>
          <div>
            <Label htmlFor="new-password">Password Awal</Label>
            <div className="relative">
              <Input
                id="new-password"
                name="password"
                type={showPassword ? "text" : "password"}
                required
                className="pr-11"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-0 top-0 inline-flex h-11 w-11 items-center justify-center text-stone-400"
                aria-label="Tampilkan password"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label htmlFor="new-role">Role</Label>
              <Select id="new-role" name="role" defaultValue="CASHIER">
                <option value="CASHIER">Kasir</option>
                <option value="SUPER_ADMIN">Super Admin</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="new-branch">Cabang Default</Label>
              <Select id="new-branch" name="branchId" defaultValue="">
                <option value="">- Tanpa cabang -</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm text-stone-700">
            <input type="checkbox" name="isActive" defaultChecked className="h-4 w-4" />
            Akun aktif
          </label>
          <Button type="submit" className="w-full" disabled={pending}>
            <Plus className="h-4 w-4" />
            Simpan Akun
          </Button>
        </form>
      </Modal>

      {/* Edit */}
      <Modal
        open={Boolean(editUser)}
        onClose={() => setEditUser(null)}
        title="Edit Profil & Role"
        description={editUser ? `@${editUser.username}` : undefined}
      >
        {editUser ? (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              run(
                () =>
                  updateUserAction({
                    userId: editUser.id,
                    name: String(fd.get("name") ?? ""),
                    username: String(fd.get("username") ?? ""),
                    role: String(fd.get("role") ?? "CASHIER"),
                    branchId: String(fd.get("branchId") ?? ""),
                  }),
                () => setEditUser(null)
              );
            }}
          >
            <div>
              <Label htmlFor="edit-name">Nama Lengkap</Label>
              <Input id="edit-name" name="name" defaultValue={editUser.name} required />
            </div>
            <div>
              <Label htmlFor="edit-username">Username</Label>
              <Input id="edit-username" name="username" defaultValue={editUser.username} required />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label htmlFor="edit-role">Role</Label>
                <Select
                  id="edit-role"
                  name="role"
                  defaultValue={editUser.role}
                  disabled={editUser.isProtected}
                >
                  <option value="CASHIER">Kasir</option>
                  <option value="SUPER_ADMIN">Super Admin</option>
                </Select>
                {editUser.isProtected ? (
                  <p className="mt-1 text-[11px] text-amber-700">
                    Role akun utama dikunci sebagai Super Admin.
                  </p>
                ) : null}
              </div>
              <div>
                <Label htmlFor="edit-branch">Cabang Default</Label>
                <Select id="edit-branch" name="branchId" defaultValue={editUser.branchId ?? ""}>
                  <option value="">- Tanpa cabang -</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <Button type="submit" className="w-full" disabled={pending}>
              Simpan Perubahan
            </Button>
          </form>
        ) : null}
      </Modal>

      {/* Reset password */}
      <Modal
        open={Boolean(resetUser)}
        onClose={() => setResetUser(null)}
        title="Reset Password"
        description={resetUser ? `Untuk @${resetUser.username}` : undefined}
      >
        {resetUser ? (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              run(
                () =>
                  resetPasswordAction({
                    userId: resetUser.id,
                    password: String(fd.get("password") ?? ""),
                  }),
                () => setResetUser(null)
              );
            }}
          >
            <div>
              <Label htmlFor="reset-password">Password Baru</Label>
              <div className="relative">
                <Input
                  id="reset-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  minLength={4}
                  required
                  className="pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-0 top-0 inline-flex h-11 w-11 items-center justify-center text-stone-400"
                  aria-label="Tampilkan password"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="mt-1 text-xs text-stone-500">
                Password otomatis di-hash sebelum disimpan. Riwayat shift tetap utuh.
              </p>
            </div>
            <Button type="submit" className="w-full" disabled={pending}>
              <KeyRound className="h-4 w-4" />
              Reset Password
            </Button>
          </form>
        ) : null}
      </Modal>

      {/* Tolak pendaftaran */}
      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Tolak Pendaftaran Akun?"
        description={rejectTarget ? `@${rejectTarget.username} \u00b7 ${rejectTarget.name}` : undefined}
      >
        <div className="space-y-3">
          <Alert tone="warning">
            Akun yang ditolak akan <b>dihapus permanen</b>. Tindakan ini tidak dapat dibatalkan.
          </Alert>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={() => setRejectTarget(null)}>
              Batal
            </Button>
            <Button
              type="button"
              variant="danger"
              disabled={pending}
              onClick={() => {
                if (!rejectTarget) return;
                run(
                  () => rejectUserAction(rejectTarget.id),
                  () => setRejectTarget(null)
                );
              }}
            >
              <UserX className="h-4 w-4" />
              Ya, Tolak &amp; Hapus
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
