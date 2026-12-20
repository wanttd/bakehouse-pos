import "server-only";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { prisma } from "./prisma";
import { ROLE } from "./constants";

const COOKIE_NAME = "ms_session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

function secretKey() {
  const secret = process.env.AUTH_SECRET || "insecure-dev-secret";
  return new TextEncoder().encode(secret);
}

export async function createSession(userId: string, sessionId: string) {
  const token = await new SignJWT({ sub: userId, sid: sessionId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secretKey());

  const store = await cookies();
  store.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function destroySession() {
  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value;

  // Hanya lepas sesi aktif bila cookie ini memang sesi yang sedang aktif,
  // supaya device lama tidak bisa mematikan sesi device baru.
  if (token) {
    try {
      const { payload } = await jwtVerify(token, secretKey());
      if (payload.sub && payload.sid) {
        await prisma.user.updateMany({
          where: { id: payload.sub, activeSessionId: String(payload.sid) },
          data: { activeSessionId: null },
        });
      }
    } catch {
      // token tidak valid, cukup hapus cookie
    }
  }

  store.delete(COOKIE_NAME);
}

export type SessionUser = {
  id: string;
  name: string;
  username: string;
  role: string;
  branchId: string | null;
  isProtected: boolean;
};

export async function getSessionUser(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value;
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, secretKey());
    const userId = payload.sub;
    if (!userId) return null;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        username: true,
        role: true,
        branchId: true,
        isProtected: true,
        isActive: true,
        activeSessionId: true,
      },
    });
    if (!user || !user.isActive) return null;

    // 1 akun kasir = 1 device aktif. Login di device baru menggantikan sesi lama.
    if (user.role === ROLE.CASHIER) {
      if (!payload.sid || !user.activeSessionId || String(payload.sid) !== user.activeSessionId) {
        return null;
      }
    }

    return {
      id: user.id,
      name: user.name,
      username: user.username,
      role: user.role,
      branchId: user.branchId,
      isProtected: user.isProtected,
    };
  } catch {
    return null;
  }
}

export function hashPassword(password: string) {
  return bcrypt.hashSync(password, 10);
}

export function verifyPassword(password: string, hash: string) {
  return bcrypt.compareSync(password, hash);
}
