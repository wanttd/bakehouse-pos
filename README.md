# MS POS - Malang Strudel Bakehouse

Webapp kasir POS multi-cabang sesuai **PRD v6.5 (Final)**: tema **Forest Green & White** dengan **navigasi kiri (rail mobile / sidebar desktop) tanpa bottom bar**, target deploy **Cloudflare Pages/Workers**, shift kasir dengan **ID Shift otomatis `SHF/...`** dan **filter ID Shift di Tab Laporan**, penguncian sesi & **Sign Out diblokir saat shift aktif**, dialog konfirmasi terpusat di layer teratas viewport, transfer stok masuk, pemakaian barang multi-item, stok opname dengan **pop-up keterangan selisih, status `Balance`, dan verifikasi selisih oleh Teddy**, penjualan Cash/QRIS dengan **keranjang di bagian atas halaman** dan **stok kartu produk tersinkron real-time terhadap isi keranjang**, struk thermal & struk `.jpeg` WhatsApp (langsung ke ruang chat `wa.me`), Tab Transaksi, **Tab Notifikasi** (pusat persetujuan edit/void transaksi, edit/hapus transfer masuk & pemakaian barang, serta verifikasi selisih opname dengan badge gabungan), Tab Customer, Tab Account Management, **Tab Profile (identitas & logo toko)**, Receipt Customizer, **invoice otomatis `INV-IN`/`INV-OUT` + cetak ulang `.JPEG`**, laporan lengkap dengan ekspor **`.JPEG` 4 bagian** (termasuk detail produk per cara pembayaran) dan **`.XLSX`**, serta **laporan & ringkasan shift 4 bagian `.jpeg`** siap kirim ke Telegram **tanpa Bot API** (native share/unduh) dengan jaminan Zero-NaN.

## Stack

- **Next.js 15 (App Router)** + React 19 + TypeScript
- **Tailwind CSS 4** + Lucide Icons
- **Prisma ORM** + SQLite (dev lokal) &mdash; mudah diganti PostgreSQL (Supabase/Neon) untuk produksi
- **Sesi JWT HTTP-only** (jose) + **bcrypt** untuk password
- **html-to-image** untuk struk/laporan `.jpeg`, **qrcode** untuk QR struk, **SheetJS (xlsx)** untuk ekspor Excel
- Deployment target: **Netlify** (`@netlify/plugin-nextjs`)

## Menjalankan lokal

```bash
npm install
npm run db:push     # buat database dev (prisma/dev.db)
npm run db:seed     # akun Teddy, 10 produk, 2 cabang contoh, profil toko
npm run dev         # http://localhost:3000
```

## Akun default

Super Admin dibuat saat seeding dan **tidak ditampilkan di halaman login**:

- **Username:** `Teddy`
- **Password:** `1234` (hashed bcrypt di database)

Kasir dapat mendaftar sendiri lewat halaman Register (role otomatis Kasir) atau dibuatkan Teddy di Tab Account Management.

## Perintah

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | Server development |
| `npm run build` | Build produksi |
| `npm run start` | Jalankan hasil build |
| `npm run db:push` | Sinkronkan schema Prisma ke database |
| `npm run db:seed` | Seed data awal |
| `npm run test:e2e` | E2E Playwright (server harus berjalan) |

## Alur utama

1. **Teddy** login &rarr; atur identitas/logo toko di **Profile**, cabang, produk, promo, tampilan struk, dan akun staf.
2. **Kasir** register/login &rarr; pilih cabang &rarr; buka shift (stok seluruh produk otomatis `0`).
3. Kasir mengisi **Transfer Stok Masuk** &rarr; stok bertambah &rarr; jual di menu **Kasir**.
4. Setiap transaksi bisa dicetak atau dikirim sebagai struk `.jpeg` via WhatsApp (nomor wajib, otomatis masuk database Customer, langsung membuka chat tujuan).
5. Koreksi transaksi (edit/void) **dan** koreksi riwayat transfer masuk/pemakaian diajukan kasir, lalu seluruhnya masuk ke **Tab Notifikasi** Teddy untuk disetujui/ditolak (validasi anti-minus stok).
6. Tutup shift: isi uang fisik modal & sales tunai, voucher, stok opname &rarr; **3 bagian laporan `.jpeg`** siap dibagikan ke Grup Telegram (Share Sheet / unduh + salin ringkasan) atau diunduh. Tutup shift diblokir selama ada pengajuan pending.
7. Teddy dapat mengunduh rekap laporan sebagai **`.JPEG` 3 bagian** (format identik laporan tutup shift) atau **`.XLSX`** multi-sheet di Tab Laporan.

## Deploy ke Cloudflare (Target PRD v6.5)

Konfigurasi Cloudflare sudah disiapkan dan database **D1** sudah dibuat:

- **Database D1:** `bakehouse-pos` (region APAC), binding `DB` di `wrangler.jsonc`
- **Schema:** 19 tabel sudah diterapkan dari `cloudflare/d1-schema.sql`
- **Seed awal:** akun `Teddy`, 10 produk, 2 cabang, profil toko & konfigurasi struk (`cloudflare/d1-seed.sql`)

```bash
npm run cf:build      # build Next.js + transform OpenNext (Prisma no-engine) lalu restore client lokal
npm run cf:preview    # pratinjau lokal dengan workerd
npm run cf:deploy     # deploy ke Cloudflare Workers/Pages
```

Perintah database D1:

```bash
npm run cf:db:schema  # terapkan schema ke D1 remote
npm run cf:db:seed    # generate + terapkan seed awal ke D1 remote
npx wrangler d1 execute bakehouse-pos --remote --command "SELECT * FROM Product"
```

Set secret produksi sebelum deploy:

```bash
npx wrangler secret put AUTH_SECRET
```

**Cara kerja database:** `src/lib/prisma.ts` mendeteksi runtime Workers dan memakai `@prisma/adapter-d1` dengan binding `DB`; di lokal tetap memakai SQLite (`dev.db`). `npm run cf:build` otomatis men-generate Prisma Client tanpa native engine untuk Workers, lalu mengembalikan client lokal setelah build.

**Catatan `_redirects`:** aturan SPA `/* /index.html 200` dari PRD **tidak dipakai** karena aplikasi ini server-rendered (bukan SPA statis) &mdash; aturan tersebut akan memutus routing server. File `_headers` (keamanan & cache) sudah disertakan di `public/`.

### Alternatif: Netlify

Konfigurasi Netlify tetap tersedia (`netlify.toml`):

1. Siapkan PostgreSQL dan set `DATABASE_URL` produksi, lalu jalankan `npm run netlify:init-db`.
2. Set `DATABASE_URL` dan `AUTH_SECRET` di Environment Variables Netlify.
3. Deploy via `npx netlify-cli deploy --build --prod` atau hubungkan repo Git.

> Catatan: file SQLite `dev.db` tidak ikut deploy; `prisma/.netlify-schema.prisma` digenerate otomatis saat build dan di-gitignore.

## Catatan keamanan

- Password di-hash bcrypt; halaman login tidak menampilkan akun demo.
- **1 akun kasir hanya aktif di 1 device**: login di device baru otomatis mengakhiri sesi device lama.
- Server memvalidasi role pada setiap aksi (Kasir terkunci pada cabang/shift aktif, Tab Customer & Account Management hanya Super Admin).
- Stok divalidasi di server dalam transaksi atomik (tidak pernah minus).
- Akun utama `Teddy` dilindungi dari penghapusan, penonaktifan, dan penurunan role.

## Struktur ringkas

```
prisma/            schema + seed
src/app/           halaman App Router & server actions
  (app)/           area login: pos, transactions, customers, accounts, reports, settings, shift, stock
  api/             route handler (CSV customer, XLSX laporan)
  actions/         server actions (auth, shift, sale, stock, transaction, account, settings, profile)
src/components/    UI, layout, receipt, report
src/lib/           db, sesi, akses, format, safe-number, whatsapp, pricing, shift-summary
```
