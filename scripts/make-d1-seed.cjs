const fs = require("node:fs");
const bcrypt = require("bcryptjs");

const PRODUCTS = [
  ["prd_01", "MS SOURDOUGH COKLAT", "Sourdough", 25000],
  ["prd_02", "MS SOURDOUGH CRANBERRY", "Sourdough", 32000],
  ["prd_03", "MS SOURDOUGH SMOKED BEEF & CHEESE", "Sourdough", 32000],
  ["prd_04", "MS SOURDOUGH UBI CHEESE SCRAMBLE", "Sourdough", 22000],
  ["prd_05", "MS SALT BREAD COKLAT", "Salt Bread", 15000],
  ["prd_06", "MS SALT BREAD GARLIC BUTTER", "Salt Bread", 24000],
  ["prd_07", "MS SALT BREAD HERBS", "Salt Bread", 15000],
  ["prd_08", "MS SALT BREAD MEAT CRAB", "Salt Bread", 22000],
  ["prd_09", "MS SALT BREAD ORIGINAL", "Salt Bread", 14000],
  ["prd_10", "MS SALT BREAD SELAI KAYA ( LAOBAN )", "Salt Bread", 20000],
];

const BRANCHES = [
  ["br_mlg_sh", "Malang - Soekarno Hatta", "MLG-SH", "Jl. Soekarno Hatta, Malang", "0341-000001"],
  ["br_btu", "Batu", "BTU-01", "Jl. Diponegoro, Batu", "0341-000002"],
];

const now = Date.now();
const isoNow = new Date(now).toISOString().replace("Z", "+00:00");

function sql(value) {
  if (value === null || value === undefined) return "NULL";
  return "'" + String(value).replace(/'/g, "''") + "'";
}

const lines = [];
lines.push("-- Seed awal database D1 - MS POS Malang Strudel Bakehouse");
lines.push("-- Jalankan: npx wrangler d1 execute bakehouse-pos --remote --file=cloudflare/d1-seed.sql");
lines.push("");

for (const [id, name, code, address, phone] of BRANCHES) {
  lines.push(
    `INSERT OR IGNORE INTO "Branch" ("id","name","code","address","phone","isActive","createdAt") VALUES (${sql(id)},${sql(name)},${sql(code)},${sql(address)},${sql(phone)},1,${isoNow});`
  );
}

lines.push(
  `INSERT OR IGNORE INTO "User" ("id","name","username","passwordHash","role","branchId","isActive","isProtected","createdAt","updatedAt") VALUES (${sql("usr_teddy_default")},${sql("Teddy")},${sql("Teddy")},${sql(bcrypt.hashSync("1234", 10))},${sql("SUPER_ADMIN")},NULL,1,1,${isoNow},${isoNow});`
);

for (const [id, name, category, price] of PRODUCTS) {
  lines.push(
    `INSERT OR IGNORE INTO "Product" ("id","name","category","price","isActive","createdAt") VALUES (${sql(id)},${sql(name)},${sql(category)},${price},1,${isoNow});`
  );
}

lines.push(
  `INSERT OR IGNORE INTO "ReceiptConfig" ("id","paperWidth","dividerStyle","fontSize","showLogo","logoUrl","headerTitle","headerSubtitle","showBranchAddress","showBranchPhone","showInvoiceNo","showCashier","showCustomerWa","showPaymentMethod","showItemCount","footerMessage","socialMedia","showQr","qrUrl","updatedAt") VALUES (${sql("global")},58,${sql("DASH")},${sql("NORMAL")},0,NULL,${sql("MALANG STRUDEL BAKEHOUSE")},${sql("Oleh-Oleh Khas Malang")},1,1,1,1,1,1,1,${sql("Terima Kasih Atas Kunjungan Anda\nOleh-Oleh Khas Malang")},${sql("IG: @malangstrudel")},0,NULL,${isoNow});`
);

lines.push(
  `INSERT OR IGNORE INTO "StoreProfile" ("id","brandName","tagline","address","phone","socialMedia","logoDataUrl","updatedAt") VALUES (${sql("global")},${sql("Malang Strudel Bakehouse")},${sql("Oleh-Oleh Khas Malang")},${sql("Malang, Jawa Timur")},${sql("0341-000000")},${sql("IG: @malangstrudel")},NULL,${isoNow});`
);

lines.push("");
lines.push("SELECT 'Seed selesai' AS status;");

fs.mkdirSync("cloudflare", { recursive: true });
fs.writeFileSync("cloudflare/d1-seed.sql", lines.join("\n"), "utf8");
console.log("cloudflare/d1-seed.sql dibuat (" + lines.length + " baris).");
