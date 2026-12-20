const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");

const prisma = new PrismaClient();

(async () => {
  await prisma.user.deleteMany({ where: { username: { startsWith: "regtest" } } });
  await prisma.user.upsert({
    where: { username: "sessiontest" },
    update: { passwordHash: bcrypt.hashSync("1234", 10), isActive: true, role: "CASHIER" },
    create: {
      name: "Session Test",
      username: "sessiontest",
      passwordHash: bcrypt.hashSync("1234", 10),
      role: "CASHIER",
      isActive: true,
    },
  });

  let cashier = await prisma.user.findUnique({ where: { username: "testkasir" } });
  if (!cashier) {
    cashier = await prisma.user.create({
      data: {
        name: "Test Kasir",
        username: "testkasir",
        passwordHash: bcrypt.hashSync("1234", 10),
        role: "CASHIER",
        isActive: true,
      },
    });
  }

  const shifts = await prisma.shift.findMany({
    where: { cashierId: cashier.id },
    select: { id: true },
  });
  const ids = shifts.map((s) => s.id);
  if (ids.length > 0) {
    await prisma.transaction.deleteMany({ where: { shiftId: { in: ids } } });
    await prisma.stockTransfer.deleteMany({ where: { shiftId: { in: ids } } });
    await prisma.stockUsage.deleteMany({ where: { shiftId: { in: ids } } });
    await prisma.shiftStockOpname.deleteMany({ where: { shiftId: { in: ids } } });
    await prisma.stockCorrectionRequest.deleteMany({
      where: { OR: [{ requesterId: cashier.id }, { shiftId: { in: ids } }] },
    });
    await prisma.shift.deleteMany({ where: { id: { in: ids } } });
  }
  await prisma.branchStock.updateMany({ data: { qty: 0 } });
  await prisma.branch.deleteMany({ where: { code: { startsWith: "TST" } } });
  console.log("E2E setup selesai (testkasir tanpa shift, stok 0).");
  await prisma.$disconnect();
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
