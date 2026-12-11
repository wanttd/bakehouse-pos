-- Normalisasi DateTime D1: integer epoch ms -> teks ISO +00:00 (format @prisma/adapter-d1)
-- Jalankan: npx wrangler d1 execute bakehouse-pos --remote --file=cloudflare/d1-normalize-dates.sql

UPDATE "User" SET "createdAt" = strftime('%Y-%m-%dT%H:%M:%f', "createdAt"/1000.0, 'unixepoch') || '+00:00' WHERE typeof("createdAt") = 'integer';
UPDATE "User" SET "updatedAt" = strftime('%Y-%m-%dT%H:%M:%f', "updatedAt"/1000.0, 'unixepoch') || '+00:00' WHERE typeof("updatedAt") = 'integer';
UPDATE "Branch" SET "createdAt" = strftime('%Y-%m-%dT%H:%M:%f', "createdAt"/1000.0, 'unixepoch') || '+00:00' WHERE typeof("createdAt") = 'integer';
UPDATE "Product" SET "createdAt" = strftime('%Y-%m-%dT%H:%M:%f', "createdAt"/1000.0, 'unixepoch') || '+00:00' WHERE typeof("createdAt") = 'integer';
UPDATE "Shift" SET "openedAt" = strftime('%Y-%m-%dT%H:%M:%f', "openedAt"/1000.0, 'unixepoch') || '+00:00' WHERE typeof("openedAt") = 'integer';
UPDATE "Shift" SET "closedAt" = strftime('%Y-%m-%dT%H:%M:%f', "closedAt"/1000.0, 'unixepoch') || '+00:00' WHERE typeof("closedAt") = 'integer';
UPDATE "Shift" SET "opnameVerifiedAt" = strftime('%Y-%m-%dT%H:%M:%f', "opnameVerifiedAt"/1000.0, 'unixepoch') || '+00:00' WHERE typeof("opnameVerifiedAt") = 'integer';
UPDATE "Shift" SET "createdAt" = strftime('%Y-%m-%dT%H:%M:%f', "createdAt"/1000.0, 'unixepoch') || '+00:00' WHERE typeof("createdAt") = 'integer';
UPDATE "StockTransfer" SET "createdAt" = strftime('%Y-%m-%dT%H:%M:%f', "createdAt"/1000.0, 'unixepoch') || '+00:00' WHERE typeof("createdAt") = 'integer';
UPDATE "StockUsage" SET "createdAt" = strftime('%Y-%m-%dT%H:%M:%f', "createdAt"/1000.0, 'unixepoch') || '+00:00' WHERE typeof("createdAt") = 'integer';
UPDATE "Transaction" SET "requestedAt" = strftime('%Y-%m-%dT%H:%M:%f', "requestedAt"/1000.0, 'unixepoch') || '+00:00' WHERE typeof("requestedAt") = 'integer';
UPDATE "Transaction" SET "decidedAt" = strftime('%Y-%m-%dT%H:%M:%f', "decidedAt"/1000.0, 'unixepoch') || '+00:00' WHERE typeof("decidedAt") = 'integer';
UPDATE "Transaction" SET "createdAt" = strftime('%Y-%m-%dT%H:%M:%f', "createdAt"/1000.0, 'unixepoch') || '+00:00' WHERE typeof("createdAt") = 'integer';
UPDATE "Customer" SET "lastReceiptSentAt" = strftime('%Y-%m-%dT%H:%M:%f', "lastReceiptSentAt"/1000.0, 'unixepoch') || '+00:00' WHERE typeof("lastReceiptSentAt") = 'integer';
UPDATE "Customer" SET "createdAt" = strftime('%Y-%m-%dT%H:%M:%f', "createdAt"/1000.0, 'unixepoch') || '+00:00' WHERE typeof("createdAt") = 'integer';
UPDATE "Customer" SET "updatedAt" = strftime('%Y-%m-%dT%H:%M:%f', "updatedAt"/1000.0, 'unixepoch') || '+00:00' WHERE typeof("updatedAt") = 'integer';
UPDATE "ReceiptLog" SET "sentAt" = strftime('%Y-%m-%dT%H:%M:%f', "sentAt"/1000.0, 'unixepoch') || '+00:00' WHERE typeof("sentAt") = 'integer';
UPDATE "AuditLog" SET "createdAt" = strftime('%Y-%m-%dT%H:%M:%f', "createdAt"/1000.0, 'unixepoch') || '+00:00' WHERE typeof("createdAt") = 'integer';
UPDATE "ReceiptConfig" SET "updatedAt" = strftime('%Y-%m-%dT%H:%M:%f', "updatedAt"/1000.0, 'unixepoch') || '+00:00' WHERE typeof("updatedAt") = 'integer';
UPDATE "Setting" SET "updatedAt" = strftime('%Y-%m-%dT%H:%M:%f', "updatedAt"/1000.0, 'unixepoch') || '+00:00' WHERE typeof("updatedAt") = 'integer';
UPDATE "StoreProfile" SET "updatedAt" = strftime('%Y-%m-%dT%H:%M:%f', "updatedAt"/1000.0, 'unixepoch') || '+00:00' WHERE typeof("updatedAt") = 'integer';
UPDATE "StockCorrectionRequest" SET "decidedAt" = strftime('%Y-%m-%dT%H:%M:%f', "decidedAt"/1000.0, 'unixepoch') || '+00:00' WHERE typeof("decidedAt") = 'integer';
UPDATE "StockCorrectionRequest" SET "createdAt" = strftime('%Y-%m-%dT%H:%M:%f', "createdAt"/1000.0, 'unixepoch') || '+00:00' WHERE typeof("createdAt") = 'integer';
UPDATE "Discount" SET "createdAt" = strftime('%Y-%m-%dT%H:%M:%f', "createdAt"/1000.0, 'unixepoch') || '+00:00' WHERE typeof("createdAt") = 'integer';
