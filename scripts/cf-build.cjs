const { execSync } = require("node:child_process");

function run(command) {
  console.log("> " + command);
  execSync(command, { stdio: "inherit", shell: true });
}

let failed = false;
try {
  // Prisma generate butuh DATABASE_URL ada; runtime Cloudflare memakai binding D1.
  if (!process.env.DATABASE_URL) process.env.DATABASE_URL = "file:./dev.db";
  // Client tanpa native engine untuk runtime Cloudflare Workers.
  run("npx prisma generate --no-engine");
  run("npx opennextjs-cloudflare build");
} catch (error) {
  failed = true;
  console.error("Build Cloudflare gagal.");
} finally {
  // Kembalikan Prisma Client lokal (SQLite + engine) agar npm run dev tetap jalan.
  try {
    run("npx prisma generate");
  } catch {
    console.error("Gagal mengembalikan Prisma Client lokal. Jalankan: npx prisma generate");
  }
}

process.exit(failed ? 1 : 0);
