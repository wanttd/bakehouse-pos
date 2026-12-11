-- Seed awal database D1 - MS POS Malang Strudel Bakehouse
-- Jalankan: npx wrangler d1 execute bakehouse-pos --remote --file=cloudflare/d1-seed.sql

INSERT OR IGNORE INTO "Branch" ("id","name","code","address","phone","isActive","createdAt") VALUES ('br_mlg_sh','Malang - Soekarno Hatta','MLG-SH','Jl. Soekarno Hatta, Malang','0341-000001',1,2026-12-11T05:41:31.217+00:00);
INSERT OR IGNORE INTO "Branch" ("id","name","code","address","phone","isActive","createdAt") VALUES ('br_btu','Batu','BTU-01','Jl. Diponegoro, Batu','0341-000002',1,2026-12-11T05:41:31.217+00:00);
INSERT OR IGNORE INTO "User" ("id","name","username","passwordHash","role","branchId","isActive","isProtected","createdAt","updatedAt") VALUES ('usr_teddy_default','Teddy','Teddy','$2b$10$MkSksxYFr/eFaOAD5nOU7eyoDeWLzFGbN9SJRxg.UBlHKi2RbEBDm','SUPER_ADMIN',NULL,1,1,2026-12-11T05:41:31.217+00:00,2026-12-11T05:41:31.217+00:00);
INSERT OR IGNORE INTO "Product" ("id","name","category","price","isActive","createdAt") VALUES ('prd_01','MS SOURDOUGH COKLAT','Sourdough',25000,1,2026-12-11T05:41:31.217+00:00);
INSERT OR IGNORE INTO "Product" ("id","name","category","price","isActive","createdAt") VALUES ('prd_02','MS SOURDOUGH CRANBERRY','Sourdough',32000,1,2026-12-11T05:41:31.217+00:00);
INSERT OR IGNORE INTO "Product" ("id","name","category","price","isActive","createdAt") VALUES ('prd_03','MS SOURDOUGH SMOKED BEEF & CHEESE','Sourdough',32000,1,2026-12-11T05:41:31.217+00:00);
INSERT OR IGNORE INTO "Product" ("id","name","category","price","isActive","createdAt") VALUES ('prd_04','MS SOURDOUGH UBI CHEESE SCRAMBLE','Sourdough',22000,1,2026-12-11T05:41:31.217+00:00);
INSERT OR IGNORE INTO "Product" ("id","name","category","price","isActive","createdAt") VALUES ('prd_05','MS SALT BREAD COKLAT','Salt Bread',15000,1,2026-12-11T05:41:31.217+00:00);
INSERT OR IGNORE INTO "Product" ("id","name","category","price","isActive","createdAt") VALUES ('prd_06','MS SALT BREAD GARLIC BUTTER','Salt Bread',24000,1,2026-12-11T05:41:31.217+00:00);
INSERT OR IGNORE INTO "Product" ("id","name","category","price","isActive","createdAt") VALUES ('prd_07','MS SALT BREAD HERBS','Salt Bread',15000,1,2026-12-11T05:41:31.217+00:00);
INSERT OR IGNORE INTO "Product" ("id","name","category","price","isActive","createdAt") VALUES ('prd_08','MS SALT BREAD MEAT CRAB','Salt Bread',22000,1,2026-12-11T05:41:31.217+00:00);
INSERT OR IGNORE INTO "Product" ("id","name","category","price","isActive","createdAt") VALUES ('prd_09','MS SALT BREAD ORIGINAL','Salt Bread',14000,1,2026-12-11T05:41:31.217+00:00);
INSERT OR IGNORE INTO "Product" ("id","name","category","price","isActive","createdAt") VALUES ('prd_10','MS SALT BREAD SELAI KAYA ( LAOBAN )','Salt Bread',20000,1,2026-12-11T05:41:31.217+00:00);
INSERT OR IGNORE INTO "ReceiptConfig" ("id","paperWidth","dividerStyle","fontSize","showLogo","logoUrl","headerTitle","headerSubtitle","showBranchAddress","showBranchPhone","showInvoiceNo","showCashier","showCustomerWa","showPaymentMethod","showItemCount","footerMessage","socialMedia","showQr","qrUrl","updatedAt") VALUES ('global',58,'DASH','NORMAL',0,NULL,'MALANG STRUDEL BAKEHOUSE','Oleh-Oleh Khas Malang',1,1,1,1,1,1,1,'Terima Kasih Atas Kunjungan Anda
Oleh-Oleh Khas Malang','IG: @malangstrudel',0,NULL,2026-12-11T05:41:31.217+00:00);
INSERT OR IGNORE INTO "StoreProfile" ("id","brandName","tagline","address","phone","socialMedia","logoDataUrl","updatedAt") VALUES ('global','Malang Strudel Bakehouse','Oleh-Oleh Khas Malang','Malang, Jawa Timur','0341-000000','IG: @malangstrudel',NULL,2026-12-11T05:41:31.217+00:00);

SELECT 'Seed selesai' AS status;