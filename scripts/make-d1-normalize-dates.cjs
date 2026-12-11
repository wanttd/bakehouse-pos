const fs = require("node:fs");

const schema = fs.readFileSync("prisma/schema.prisma", "utf8");
const lines = schema.split(/\r?\n/);

const statements = [];
let currentModel = null;

for (const line of lines) {
  const trimmed = line.trim();
  const modelMatch = trimmed.match(/^model\s+(\w+)\s*\{/);
  if (modelMatch) {
    currentModel = modelMatch[1];
    continue;
  }
  if (trimmed === "}") {
    currentModel = null;
    continue;
  }
  if (!currentModel) continue;
  const fieldMatch = trimmed.match(/^(\w+)\s+DateTime/);
  if (!fieldMatch) continue;
  const field = fieldMatch[1];
  // Adapter D1 menyimpan DateTime sebagai teks ISO (+00:00). Integer epoch ms dikonversi.
  statements.push(
    `UPDATE "${currentModel}" SET "${field}" = strftime('%Y-%m-%dT%H:%M:%f', "${field}"/1000.0, 'unixepoch') || '+00:00' WHERE typeof("${field}") = 'integer';`
  );
}

const output = [
  "-- Normalisasi DateTime D1: integer epoch ms -> teks ISO +00:00 (format @prisma/adapter-d1)",
  "-- Jalankan: npx wrangler d1 execute bakehouse-pos --remote --file=cloudflare/d1-normalize-dates.sql",
  "",
  ...statements,
  "",
].join("\n");

fs.writeFileSync("cloudflare/d1-normalize-dates.sql", output, "utf8");
console.log(`cloudflare/d1-normalize-dates.sql dibuat (${statements.length} kolom DateTime).`);
