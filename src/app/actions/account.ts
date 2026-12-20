"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/access";
import { hashPassword } from "@/lib/session";
import { ROLE, SHIFT_STATUS } from "@/lib/constants";

export type AccountState = { ok: boolean; error?: string; message?: string };

function normalize(value: string) {
  return value.trim().toLowerCase();
}

export async function createUserAction(input: {
  name: string;
  username: string;
  password: string;
  role: string;
  branchId?: string | null;
  isActive: boolean;
}): Promise<AccountState> {
  const admin = await requireAdmin();
  const name = input.name.trim();
  const username = input.username.trim();

  if (!name || !username) return { ok: false, error: "Nama lengkap dan username wajib diisi." };
  if (!/^[a-zA-Z0-9._-]+$/.test(username)) {
    return { ok: false, error: "Username hanya boleh huruf, angka, titik, garis bawah, strip." };
  }
  if ((input.password || "").length < 4) {
    return { ok: false, error: "Password minimal 4 karakter." };
  }
  const role = input.role === ROLE.SUPER_ADMIN ? ROLE.SUPER_ADMIN : ROLE.CASHIER;

  const all = await prisma.user.findMany({ select: { username: true } });
  if (all.some((u) => normalize(u.username) === normalize(username))) {
    return { ok: false, error: "Username sudah dipakai." };
  }

  const user = await prisma.user.create({
    data: {
      name,
      username,
      passwordHash: hashPassword(input.password),
      role,
      branchId: input.branchId || null,
      isActive: input.isActive,
    },
  });

  await prisma.auditLog.create({
    data: {
      userId: admin.id,
      action: "USER_CREATE",
      entity: "User",
      entityId: user.id,
      details: `Membuat user ${username} (${role})`,
    },
  });

  revalidatePath("/accounts");
  return { ok: true, message: "Akun pengguna berhasil dibuat." };
}

export async function updateUserAction(input: {
  userId: string;
  name: string;
  username: string;
  role: string;
  branchId?: string | null;
}): Promise<AccountState> {
  const admin = await requireAdmin();
  const target = await prisma.user.findUnique({ where: { id: input.userId } });
  if (!target) return { ok: false, error: "User tidak ditemukan." };

  const name = input.name.trim();
  const username = input.username.trim();
  if (!name || !username) return { ok: false, error: "Nama lengkap dan username wajib diisi." };
  const role = input.role === ROLE.SUPER_ADMIN ? ROLE.SUPER_ADMIN : ROLE.CASHIER;

  if (target.isProtected && role !== ROLE.SUPER_ADMIN) {
    return { ok: false, error: "Akun utama Teddy tidak boleh diturunkan menjadi Kasir." };
  }

  const all = await prisma.user.findMany({ select: { id: true, username: true } });
  if (all.some((u) => u.id !== target.id && normalize(u.username) === normalize(username))) {
    return { ok: false, error: "Username sudah dipakai user lain." };
  }

  await prisma.user.update({
    where: { id: target.id },
    data: { name, username, role, branchId: input.branchId || null },
  });

  await prisma.auditLog.create({
    data: {
      userId: admin.id,
      action: "USER_UPDATE",
      entity: "User",
      entityId: target.id,
      details: `Update profil/role ${username} (${role})`,
    },
  });

  revalidatePath("/accounts");
  return { ok: true, message: "Profil & role pengguna diperbarui." };
}

export async function resetPasswordAction(input: {
  userId: string;
  password: string;
}): Promise<AccountState> {
  const admin = await requireAdmin();
  if ((input.password || "").length < 4) {
    return { ok: false, error: "Password baru minimal 4 karakter." };
  }
  const target = await prisma.user.findUnique({ where: { id: input.userId } });
  if (!target) return { ok: false, error: "User tidak ditemukan." };

  await prisma.user.update({
    where: { id: target.id },
    data: { passwordHash: hashPassword(input.password) },
  });

  await prisma.auditLog.create({
    data: {
      userId: admin.id,
      action: "USER_RESET_PASSWORD",
      entity: "User",
      entityId: target.id,
      details: `Reset password ${target.username}`,
    },
  });

  return { ok: true, message: `Password ${target.username} berhasil direset.` };
}

export async function toggleUserActiveAction(userId: string): Promise<AccountState> {  const admin = await requireAdmin();
  const target = await prisma.user.findUnique({
    where: { id: userId },
    include: { shifts: { where: { status: SHIFT_STATUS.ACTIVE } } },
  });
  if (!target) return { ok: false, error: "User tidak ditemukan." };
  if (target.isProtected && target.isActive) {
    return { ok: false, error: "Akun utama Teddy tidak dapat dinonaktifkan." };
  }
  if (target.isActive && target.shifts.length > 0) {
    return {
      ok: false,
      error: "User sedang memiliki shift aktif. Tutup shift terlebih dahulu.",
    };
  }

  await prisma.user.update({
    where: { id: target.id },
    data: { isActive: !target.isActive },
  });

  await prisma.auditLog.create({
    data: {
      userId: admin.id,
      action: target.isActive ? "USER_DEACTIVATE" : "USER_ACTIVATE",
      entity: "User",
      entityId: target.id,
      details: `${target.isActive ? "Menonaktifkan" : "Mengaktifkan"} ${target.username}`,
    },
  });

  revalidatePath("/accounts");
  return {
    ok: true,
    message: `Akun ${target.username} ${target.isActive ? "dinonaktifkan" : "diaktifkan"}.`,
  };
}

export async function rejectUserAction(userId: string): Promise<AccountState> {
  const admin = await requireAdmin();
  const target = await prisma.user.findUnique({
    where: { id: userId },
    include: { _count: { select: { shifts: true, transactions: true } } },
  });
  if (!target) return { ok: false, error: "User tidak ditemukan." };
  if (target.isProtected) return { ok: false, error: "Akun utama tidak dapat dihapus." };
  if (target._count.shifts > 0 || target._count.transactions > 0) {
    return {
      ok: false,
      error: "Akun sudah memiliki riwayat shift/transaksi. Nonaktifkan saja, tidak perlu dihapus.",
    };
  }

  await prisma.user.delete({ where: { id: target.id } });
  await prisma.auditLog.create({
    data: {
      userId: admin.id,
      action: "USER_REJECT",
      entity: "User",
      entityId: target.id,
      details: `Menolak pendaftaran akun ${target.username}`,
    },
  });

  revalidatePath("/accounts");
  return { ok: true, message: `Pendaftaran ${target.username} ditolak dan akun dihapus.` };
}
