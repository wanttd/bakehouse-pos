import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const PRODUCTS = [
  { name: "MS SOURDOUGH COKLAT", category: "Sourdough", price: 25000 },
  { name: "MS SOURDOUGH CRANBERRY", category: "Sourdough", price: 32000 },
  { name: "MS SOURDOUGH SMOKED BEEF & CHEESE", category: "Sourdough", price: 32000 },
  { name: "MS SOURDOUGH UBI CHEESE SCRAMBLE", category: "Sourdough", price: 22000 },
  { name: "MS SALT BREAD COKLAT", category: "Salt Bread", price: 15000 },
  { name: "MS SALT BREAD GARLIC BUTTER", category: "Salt Bread", price: 24000 },
  { name: "MS SALT BREAD HERBS", category: "Salt Bread", price: 15000 },
  { name: "MS SALT BREAD MEAT CRAB", category: "Salt Bread", price: 22000 },
  { name: "MS SALT BREAD ORIGINAL", category: "Salt Bread", price: 14000 },
  { name: "MS SALT BREAD SELAI KAYA ( LAOBAN )", category: "Salt Bread", price: 20000 },
];

async function main() {
  // Default Super Admin. Never displayed on the public login page.
  await prisma.user.upsert({
    where: { username: "Teddy" },
    update: {
      role: "SUPER_ADMIN",
      isProtected: true,
      isActive: true,
    },
    create: {
      name: "Teddy",
      username: "Teddy",
      passwordHash: bcrypt.hashSync("1234", 10),
      role: "SUPER_ADMIN",
      isProtected: true,
      isActive: true,
    },
  });

  const branches = [
    {
      name: "Malang - Soekarno Hatta",
      code: "MLG-SH",
      address: "Jl. Soekarno Hatta, Malang",
      phone: "0341-000001",
    },
    {
      name: "Batu",
      code: "BTU-01",
      address: "Jl. Diponegoro, Batu",
      phone: "0341-000002",
    },
  ];

  for (const branch of branches) {
    await prisma.branch.upsert({
      where: { code: branch.code },
      update: { name: branch.name, address: branch.address, phone: branch.phone },
      create: branch,
    });
  }

  for (const product of PRODUCTS) {
    const existing = await prisma.product.findFirst({ where: { name: product.name } });
    if (existing) {
      await prisma.product.update({
        where: { id: existing.id },
        data: { category: product.category, price: product.price },
      });
    } else {
      await prisma.product.create({ data: product });
    }
  }

  await prisma.receiptConfig.upsert({
    where: { id: "global" },
    update: {},
    create: {
      id: "global",
      headerTitle: "MALANG STRUDEL BAKEHOUSE",
      headerSubtitle: "Oleh-Oleh Khas Malang",
      footerMessage: "Terima Kasih Atas Kunjungan Anda\nOleh-Oleh Khas Malang",
      socialMedia: "IG: @malangstrudel",
    },
  });

  for (const key of ["telegram_bot_token", "telegram_chat_id"]) {
    await prisma.setting.upsert({ where: { key }, update: {}, create: { key, value: "" } });
  }

  await prisma.storeProfile.upsert({
    where: { id: "global" },
    update: {},
    create: {
      id: "global",
      brandName: "Malang Strudel Bakehouse",
      tagline: "Oleh-Oleh Khas Malang",
      address: "Malang, Jawa Timur",
      phone: "0341-000000",
      socialMedia: "IG: @malangstrudel",
    },
  });

  console.log("Seed selesai.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
