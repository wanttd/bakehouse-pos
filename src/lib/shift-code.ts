import "server-only";
import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "./prisma";
import { wibDateKey } from "./format";

type Db = PrismaClient | Prisma.TransactionClient;

export function buildShiftPrefix(branchCode: string, date: Date = new Date()): string {
  const ymd = wibDateKey(date).replace(/-/g, "");
  const code = (branchCode || "CABANG").toUpperCase().replace(/[^A-Z0-9-]/g, "");
  return `SHF/${ymd}/${code}-`;
}

export async function nextShiftCode(
  db: Db,
  branchCode: string,
  date: Date = new Date()
): Promise<string> {
  const prefix = buildShiftPrefix(branchCode, date);
  const rows = await db.shift.findMany({
    where: { shiftCode: { startsWith: prefix } },
    select: { shiftCode: true },
  });
  const max = rows.reduce((acc, row) => {
    const seq = Number((row.shiftCode ?? "").slice(prefix.length));
    return Number.isFinite(seq) && seq > acc ? seq : acc;
  }, 0);
  return prefix + String(max + 1).padStart(4, "0");
}

/** Normalisasi shift lama tanpa ID Shift. */
export async function ensureShiftCodes(): Promise<void> {
  const shifts = await prisma.shift.findMany({
    where: { shiftCode: null },
    orderBy: { openedAt: "asc" },
    select: { id: true, branchId: true, openedAt: true },
  });
  if (shifts.length === 0) return;

  const branches = await prisma.branch.findMany({ select: { id: true, code: true } });
  const branchMap = new Map(branches.map((b) => [b.id, b.code]));

  for (const shift of shifts) {
    const code = await nextShiftCode(
      prisma,
      branchMap.get(shift.branchId) ?? "CABANG",
      shift.openedAt
    );
    await prisma.shift.update({ where: { id: shift.id }, data: { shiftCode: code } });
  }
}
