const { execSync } = require("node:child_process");

function run(command) {
  console.log("> " + command);
  execSync(command, { stdio: "inherit", shell: true });
}

try {
  // Prisma generate butuh DATABASE_URL ada; runtime Cloudflare memakai binding D1.
  if (!process.env.DATABASE_URL) process.env.DATABASE_URL = "file:./dev.db";
  // Driver adapter D1 membutuhkan client hasil generate normal (bukan --no-engine).
  run("npx prisma generate");
  run("npx opennextjs-cloudflare build");
} catch {
  console.error("Build Cloudflare gagal.");
  process.exit(1);
}
