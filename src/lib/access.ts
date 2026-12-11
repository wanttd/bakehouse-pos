import "server-only";
import { redirect } from "next/navigation";
import { prisma } from "./prisma";
import { getSessionUser, type SessionUser } from "./session";
import { ROLE, SHIFT_STATUS } from "./constants";

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== ROLE.SUPER_ADMIN) redirect("/pos");
  return user;
}

export async function getActiveShift(userId: string) {
  return prisma.shift.findFirst({
    where: { cashierId: userId, status: SHIFT_STATUS.ACTIVE },
    include: { branch: true, cashier: true },
    orderBy: { openedAt: "desc" },
  });
}

export async function requireActiveShift() {
  const user = await requireUser();
  if (user.role === ROLE.SUPER_ADMIN) return { user, shift: null };
  const shift = await getActiveShift(user.id);
  if (!shift) redirect("/select-branch");
  return { user, shift };
}

export async function getActiveShiftForBranch(branchId: string) {
  return prisma.shift.findFirst({
    where: { branchId, status: SHIFT_STATUS.ACTIVE },
    include: { cashier: true, branch: true },
    orderBy: { openedAt: "desc" },
  });
}
