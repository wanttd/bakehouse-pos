"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma, withTransaction } from "@/lib/prisma";
import { requireUser } from "@/lib/access";
import { safeInt } from "@/lib/safe-number";
import { getShiftSummary } from "@/lib/shift-summary";
import { SHIFT_STATUS, ROLE } from "@/lib/constants";
import { nextShiftCode } from "@/lib/shift-code";

export type ShiftState = { error?: string; success?: string; shiftId?: string };

export async function openShiftAction(
  _prev: ShiftState,
  formData: FormData
): Promise<ShiftState> {
  const user = await requireUser();
  const branchId = String(formData.get("branchId") || "");
  const openingCash = safeInt(formData.get("openingCash"));

  if (!branchId) return { error: "Pilih cabang terlebih dahulu." };
  if (openingCash < 0) return { error: "Modal awal tidak boleh negatif." };

  const branch = await prisma.branch.findUnique({ where: { id: branchId } });
  if (!branch || !branch.isActive) {
    return { error: "Cabang tidak ditemukan atau sedang nonaktif." };
  }
  if (!branch.isSelectable) {
    return { error: "Cabang ini disembunyikan dari pilihan buka shift." };
  }

  const existingUserShift = await prisma.shift.findFirst({
    where: { cashierId: user.id, status: SHIFT_STATUS.ACTIVE },
    include: { branch: true },
  });
  if (existingUserShift) {
    if (existingUserShift.branchId === branchId) redirect("/pos");
    return {
      error: `Anda masih memiliki shift aktif di ${existingUserShift.branch.name}. Tutup shift tersebut terlebih dahulu.`,
    };
  }

  const branchShift = await prisma.shift.findFirst({
    where: { branchId, status: SHIFT_STATUS.ACTIVE },
    include: { cashier: true },
  });
  if (branchShift) {
    return {
      error: `Cabang ini sedang dipakai shift aktif oleh ${branchShift.cashier.name}.`,
    };
  }

  const products = await prisma.product.findMany({ select: { id: true } });

  await withTransaction(async (tx) => {
    const shiftCode = await nextShiftCode(tx, branch.code);
    await tx.shift.create({
      data: { shiftCode, branchId, cashierId: user.id, openingCash },
    });
    for (const product of products) {
      await tx.branchStock.upsert({
        where: { branchId_productId: { branchId, productId: product.id } },
        create: { branchId, productId: product.id, qty: 0 },
        update: { qty: 0 },
      });
    }
    await tx.auditLog.create({
      data: {
        userId: user.id,
        action: "SHIFT_OPEN",
        entity: "Shift",
        details: `Buka shift di ${branch.name} dengan modal ${openingCash}`,
      },
    });
  });

  revalidatePath("/pos");
  redirect("/pos");
}

export async function closeShiftAction(
  _prev: ShiftState,
  formData: FormData
): Promise<ShiftState> {
  const user = await requireUser();
  const shiftId = String(formData.get("shiftId") || "");
  const shift = await prisma.shift.findUnique({ where: { id: shiftId } });
  if (!shift || shift.cashierId !== user.id || shift.status !== SHIFT_STATUS.ACTIVE) {
    return { error: "Shift aktif tidak ditemukan untuk akun ini." };
  }

  const summary = await getShiftSummary(shiftId);
  if (!summary) return { error: "Data shift tidak ditemukan." };

  const actualModalCash = safeInt(formData.get("actualModalCash"));
  const actualCashSales = safeInt(formData.get("actualCashSales"));
  const vouchers = safeInt(formData.get("vouchers"));
  const voucherNote = String(formData.get("voucherNote") || "").trim() || null;

  if (actualModalCash < 0 || actualCashSales < 0) {
    return { error: "Nominal uang fisik tidak boleh negatif." };
  }
  if (vouchers < 0) return { error: "Jumlah voucher tidak boleh negatif." };
  if (summary.pendingRequests > 0) {
    return {
      error:
        "Tutup shift diblokir: masih ada pengajuan koreksi transaksi/stok yang menunggu keputusan Teddy.",
    };
  }

  const opnameInputs = summary.opnameRows.map((row) => {
    const raw = formData.get(`physical_${row.productId}`);
    const physical = raw === null || String(raw).trim() === "" ? 0 : safeInt(raw);
    const rawNote = String(formData.get(`note_${row.productId}`) || "").trim();
    const variance = physical - row.systemStock;
    const note = variance === 0 ? "Balance" : rawNote || null;
    return { ...row, physical, note, variance };
  });

  for (const row of opnameInputs) {
    if (row.physical < 0) {
      return { error: `Stok fisik ${row.productName} tidak boleh negatif.` };
    }
    if (row.variance !== 0 && !row.note) {
      return {
        error: `Keterangan wajib diisi untuk selisih stok produk ${row.productName}.`,
      };
    }
  }

  await withTransaction(async (tx) => {
    const hasOpnameVariance = opnameInputs.some((row) => row.variance !== 0);
    await tx.shift.update({
      where: { id: shiftId },
      data: {
        status: SHIFT_STATUS.CLOSED,
        closedAt: new Date(),
        actualModalCash,
        actualCashSales,
        vouchersDistributed: vouchers,
        voucherNote,
        opnameStatus: hasOpnameVariance ? "PENDING" : "BALANCE",
        telegramStatus: "PENDING",
      },
    });

    for (const row of opnameInputs) {
      await tx.shiftStockOpname.create({
        data: {
          shiftId,
          productId: row.productId,
          productName: row.productName,
          initialStock: row.initialStock,
          transferredIn: row.transferredIn,
          soldQty: row.soldQty,
          usageQty: row.usageQty,
          systemStock: row.systemStock,
          physicalStock: row.physical,
          variance: row.variance,
          note: row.note,
        },
      });
    }

    await tx.transaction.updateMany({
      where: { shiftId, status: { in: ["EDIT_PENDING", "VOID_PENDING"] } },
      data: {
        status: "COMPLETED",
        requestType: null,
        requestReason: null,
        requestedAt: null,
        decisionNote: "Pengajuan dibatalkan otomatis karena shift ditutup.",
      },
    });

    await tx.auditLog.create({
      data: {
        userId: user.id,
        action: "SHIFT_CLOSE",
        entity: "Shift",
        entityId: shiftId,
        details: `Tutup shift. Uang fisik modal ${actualModalCash}, sales tunai ${actualCashSales}, voucher ${vouchers}.`,
      },
    });
  });

  return { success: "Shift berhasil ditutup.", shiftId };
}

export async function getShiftSummaryAction(shiftId: string) {
  const user = await requireUser();
  const shift = await prisma.shift.findUnique({ where: { id: shiftId } });
  if (!shift) return null;
  if (user.role !== "SUPER_ADMIN") {
    if (shift.cashierId !== user.id) {
      const active = await prisma.shift.findFirst({
        where: { cashierId: user.id, status: "ACTIVE" },
      });
      if (!active || active.branchId !== shift.branchId) return null;
    }
  }
  return getShiftSummary(shiftId);
}

export async function verifyOpnameAction(input: {
  shiftId: string;
  note?: string;
}): Promise<{ ok: boolean; error?: string; message?: string }> {
  const admin = await requireUser();
  if (admin.role !== ROLE.SUPER_ADMIN) {
    return { ok: false, error: "Hanya Super Admin yang dapat memverifikasi selisih opname." };
  }

  const shift = await prisma.shift.findUnique({ where: { id: input.shiftId } });
  if (!shift) return { ok: false, error: "Shift tidak ditemukan." };
  if (shift.opnameStatus !== "PENDING") {
    return { ok: false, error: "Tidak ada selisih opname yang menunggu verifikasi." };
  }

  const note = (input.note || "").trim() || null;
  await prisma.shift.update({
    where: { id: shift.id },
    data: {
      opnameStatus: "VERIFIED",
      opnameVerifiedById: admin.id,
      opnameVerifiedAt: new Date(),
      opnameAdminNote: note,
    },
  });

  await prisma.auditLog.create({
    data: {
      userId: admin.id,
      action: "OPNAME_VERIFY",
      entity: "Shift",
      entityId: shift.id,
      details: `${shift.shiftCode ?? shift.id}: selisih opname diverifikasi${note ? ` (${note})` : ""}`,
    },
  });

  revalidatePath("/notifications");
  revalidatePath("/reports");
  return { ok: true, message: "Selisih opname berhasil diverifikasi." };
}
