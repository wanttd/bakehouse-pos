const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

(async () => {
  const testUser = await prisma.user.findUnique({ where: { username: "testkasir" } });
  await prisma.user.deleteMany({ where: { username: "sessiontest" } });
  await prisma.user.deleteMany({ where: { username: { startsWith: "regtest" } } });
  if (testUser) {
    const shifts = await prisma.shift.findMany({
      where: { cashierId: testUser.id },
      select: { id: true },
    });
    const shiftIds = shifts.map((s) => s.id);

    await prisma.transaction.deleteMany({ where: { shiftId: { in: shiftIds } } });
    await prisma.stockTransfer.deleteMany({ where: { shiftId: { in: shiftIds } } });
    await prisma.stockUsage.deleteMany({ where: { shiftId: { in: shiftIds } } });
    await prisma.shiftStockOpname.deleteMany({ where: { shiftId: { in: shiftIds } } });
    await prisma.stockCorrectionRequest.deleteMany({
      where: { OR: [{ requesterId: testUser.id }, { shiftId: { in: shiftIds } }] },
    });
    await prisma.shift.deleteMany({ where: { id: { in: shiftIds } } });
    await prisma.user.delete({ where: { id: testUser.id } });
    console.log(`Data tes ${testUser.username} dihapus (${shiftIds.length} shift).`);
  } else {
    console.log("Tidak ada user tes.");
  }

  // Reset stok cabang hanya bila tidak ada shift aktif di cabang tersebut.
  const activeShifts = await prisma.shift.findMany({
    where: { status: "ACTIVE" },
    select: { branchId: true },
  });
  const lockedBranches = new Set(activeShifts.map((s) => s.branchId));
  const stocks = await prisma.branchStock.findMany({ select: { id: true, branchId: true } });
  const resettable = stocks.filter((s) => !lockedBranches.has(s.branchId)).map((s) => s.id);
  if (resettable.length > 0) {
    await prisma.branchStock.updateMany({
      where: { id: { in: resettable } },
      data: { qty: 0 },
    });
  }
  console.log(`Stok ${resettable.length} baris cabang tanpa shift aktif direset ke 0.`);
  await prisma.$disconnect();
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
