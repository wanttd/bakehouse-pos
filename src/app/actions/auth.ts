"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { createSession, destroySession, hashPassword, verifyPassword } from "@/lib/session";
import { ROLE } from "@/lib/constants";

export type AuthState = { error?: string; success?: string };

function postLoginPath(role: string) {
  return role === ROLE.SUPER_ADMIN ? "/dashboard" : "/select-branch";
}

export async function loginAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const username = String(formData.get("username") || "").trim();
  const password = String(formData.get("password") || "");

  if (!username || !password) {
    return { error: "Username dan password wajib diisi." };
  }

  const users = await prisma.user.findMany({
    select: { id: true, username: true, passwordHash: true, isActive: true, role: true },
  });
  const user = users.find((u) => u.username.toLowerCase() === username.toLowerCase());

  if (!user || !verifyPassword(password, user.passwordHash)) {
    return { error: "Username atau password salah." };
  }
  if (!user.isActive) {
    return { error: "Akun belum disetujui atau sedang nonaktif. Hubungi Super Admin." };
  }

  const sessionId = crypto.randomUUID();
  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date(), activeSessionId: sessionId },
  });
  await createSession(user.id, sessionId);
  redirect(postLoginPath(user.role));
}

export async function registerAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const name = String(formData.get("name") || "").trim();
  const username = String(formData.get("username") || "").trim();
  const password = String(formData.get("password") || "");
  const confirm = String(formData.get("confirm") || "");

  if (!name || !username || !password) {
    return { error: "Nama lengkap, username, dan password wajib diisi." };
  }
  if (username.length < 3) {
    return { error: "Username minimal 3 karakter." };
  }
  if (!/^[a-zA-Z0-9._-]+$/.test(username)) {
    return { error: "Username hanya boleh huruf, angka, titik, garis bawah, atau strip." };
  }
  if (password.length < 4) {
    return { error: "Password minimal 4 karakter." };
  }
  if (password !== confirm) {
    return { error: "Konfirmasi password tidak cocok." };
  }

  const existing = await prisma.user.findMany({ select: { username: true } });
  if (existing.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
    return { error: "Username sudah dipakai. Pilih username lain." };
  }

  const user = await prisma.user.create({
    data: {
      name,
      username,
      passwordHash: hashPassword(password),
      role: ROLE.CASHIER,
      isActive: false,
    },
  });

  await prisma.auditLog.create({
    data: {
      action: "USER_REGISTER",
      entity: "User",
      entityId: user.id,
      details: `Pendaftaran akun kasir ${username} menunggu persetujuan Super Admin`,
    },
  });

  redirect("/login?registered=pending");
}

export async function logoutAction() {
  await destroySession();
  redirect("/login");
}
