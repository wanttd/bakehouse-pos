const fs = require("node:fs");
const path = require("node:path");

const sourcePath = path.join("prisma", "schema.prisma");
const outputPath = path.join("prisma", ".netlify-schema.prisma");

const schema = fs.readFileSync(sourcePath, "utf8");
const output = schema.replace(/provider\s*=\s*"sqlite"/, 'provider = "postgresql"');

if (output === schema) {
  console.error('Provider "sqlite" tidak ditemukan di schema.prisma');
  process.exit(1);
}

fs.writeFileSync(outputPath, output);
console.log("Schema Netlify (PostgreSQL) dibuat: " + outputPath);
