const { chromium } = require("playwright");

const BASE = "http://localhost:3000";

function ok(condition, message) {
  if (!condition) throw new Error("FAIL: " + message);
  console.log("OK: " + message);
}

async function login(page, username, password) {
  await page.goto(BASE + "/login");
  await page.fill("#username", username);
  await page.fill("#password", password);
  await page.click('button[type="submit"]');
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];

  function watch(page, label) {
    page.on("pageerror", (e) => errors.push(`${label} pageerror: ${e.message}`));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(`${label} console: ${msg.text()}`);
    });
  }

  // ================= REGISTRASI KASIR (BUTUH PERSETUJUAN) =================
  const regUsername = "regtest" + Date.now().toString().slice(-6);
  const regCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const regPage = await regCtx.newPage();
  await regPage.goto(BASE + "/register");
  await regPage.fill("#name", "Registrasi Test");
  await regPage.fill("#username", regUsername);
  await regPage.fill("#password", "1234");
  await regPage.fill("#confirm", "1234");
  await regPage.click('button[type="submit"]');
  await regPage.waitForURL("**/login?registered=pending", { timeout: 20000 });
  ok(
    await regPage.getByText(/menunggu persetujuan Super Admin/).isVisible(),
    "Registrasi kasir menunggu persetujuan Teddy"
  );
  await regPage.fill("#username", regUsername);
  await regPage.fill("#password", "1234");
  await regPage.click('button[type="submit"]');
  await regPage.getByText(/belum disetujui/).waitFor({ timeout: 20000 });
  ok(true, "Akun kasir baru belum bisa login sebelum disetujui");
  await regCtx.close();

  // ================= ADMIN =================
  const adminCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const admin = await adminCtx.newPage();
  watch(admin, "ADMIN");

  await login(admin, "Teddy", "1234");
  await admin.waitForURL("**/dashboard", { timeout: 20000 });
  await admin.getByText("Dashboard Manajemen Pusat").waitFor({ timeout: 20000 });
  ok(true, "Admin login -> dashboard");

  // Teddy menyetujui akun kasir hasil registrasi
  await admin.goto(BASE + "/accounts");
  const regCard = admin.locator("div.rounded-2xl.border", { hasText: regUsername }).last();
  await regCard.getByRole("button", { name: "Setujui" }).click();
  await admin.getByText(new RegExp(`${regUsername}.*diaktifkan`)).waitFor({ timeout: 20000 });
  ok(true, "Teddy menyetujui akun kasir baru");

  const regCtx2 = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const regPage2 = await regCtx2.newPage();
  await login(regPage2, regUsername, "1234");
  await regPage2.waitForURL("**/select-branch", { timeout: 20000 });
  ok(true, "Akun kasir bisa login setelah disetujui Teddy");
  await regCtx2.close();

  for (const path of ["/transactions", "/customers", "/accounts", "/settings", "/reports", "/notifications", "/stock"]) {
    await admin.goto(BASE + path);
    const hasError = await admin.locator("text=Application error").count();
    ok(hasError === 0, `Admin page ${path} renders without error`);
  }

  await admin.goto(BASE + "/accounts");
  ok(
    (await admin.getByText(/Terakhir login:/).count()) > 0,
    "Riwayat login terakhir tampil di Tab Akun"
  );

  await admin.goto(BASE + "/settings");
  ok(
    await admin.getByText("Identitas & Logo Toko").isVisible(),
    "Tab Profile menampilkan identitas & logo toko"
  );

  // Cabang nonaktif tersembunyi dari data operasional + hapus cabang permanen
  const testBranchCode = "TST" + Date.now().toString().slice(-5);
  const testBranchName = "Cabang Tes " + testBranchCode;
  await admin.getByRole("button", { name: /Tambah Cabang/ }).click();
  await admin.fill("#branch-name", testBranchName);
  await admin.fill("#branch-code", testBranchCode);
  await admin.locator('input[name="isActive"]').uncheck();
  await admin.locator('input[name="isSelectable"]').uncheck();
  await admin.getByRole("button", { name: /Simpan Cabang/ }).click();
  await admin.getByText("Cabang baru ditambahkan.").waitFor({ timeout: 20000 });

  await admin.goto(BASE + "/transactions");
  ok(
    (await admin.locator('select[name="branchId"] option', { hasText: testBranchName }).count()) === 0,
    "Cabang nonaktif tersembunyi dari filter Transaksi"
  );

  await admin.goto(BASE + "/settings?tab=profile");
  ok(
    (await admin.getByText("Disembunyikan dari pilihan shift").count()) > 0,
    "Opsi sembunyikan cabang dari pilihan shift tersimpan"
  );
  await admin
    .locator("div.rounded-2xl.border", { hasText: testBranchName })
    .last()
    .getByRole("button", { name: "Hapus cabang" })
    .click();
  await admin.getByText("Hapus Cabang Permanen?").waitFor({ timeout: 10000 });
  ok(true, "Pop-up peringatan hapus cabang muncul");
  await admin.fill("#confirm-delete-branch", testBranchCode);
  await admin.getByRole("button", { name: /Hapus Cabang Permanen/ }).click();
  await admin.getByText(/beserta seluruh datanya berhasil dihapus/).waitFor({ timeout: 20000 });
  ok(true, "Cabang berhasil dihapus permanen setelah konfirmasi");

  // Excel (.XLSX)
  await admin.goto(BASE + "/reports");
  const [xlsxDownload] = await Promise.all([
    admin.waitForEvent("download", { timeout: 30000 }),
    admin.getByRole("link", { name: /Unduh Excel/ }).click(),
  ]);
  ok(xlsxDownload.suggestedFilename().endsWith(".xlsx"), "Ekspor Excel .XLSX berhasil diunduh");

  // Laporan .JPEG 4 bagian
  await admin.getByRole("button", { name: /Cetak \/ Unduh Laporan/ }).click();
  await admin.getByText("Laporan (.JPEG) - 4 Bagian").waitFor();
  const [jpegDownload] = await Promise.all([
    admin.waitForEvent("download", { timeout: 120000 }),
    admin.getByRole("button", { name: /Unduh Bagian 1/ }).click(),
  ]);
  ok(jpegDownload.suggestedFilename().endsWith(".jpeg"), "Laporan .JPEG bagian 1 berhasil diunduh");
  await admin.locator('[role="dialog"] button[aria-label="Tutup"]').click();
  await adminCtx.close();

  // 1 akun kasir = 1 device aktif: login device baru mengeluarkan device lama
  const deviceA = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const pageA = await deviceA.newPage();
  await login(pageA, "sessiontest", "1234");
  await pageA.waitForURL("**/select-branch", { timeout: 20000 });

  const deviceB = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const pageB = await deviceB.newPage();
  await login(pageB, "sessiontest", "1234");
  await pageB.waitForURL("**/select-branch", { timeout: 20000 });

  await pageA.reload();
  await pageA.waitForURL("**/login", { timeout: 20000 });
  ok(true, "Device lama otomatis keluar setelah login di device baru");
  await deviceA.close();
  await deviceB.close();

  // ================= KASIR : SHIFT 1 =================
  const kasirCtx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const kasir = await kasirCtx.newPage();
  watch(kasir, "KASIR");

  await login(kasir, "testkasir", "1234");
  await kasir.waitForURL("**/select-branch", { timeout: 20000 });
  ok(true, "Kasir login -> pilih cabang");

  await kasir.locator('button:not([disabled]):has-text("Buka Shift di Cabang Ini")').first().click();
  await kasir.fill("#openingCash", "100000");
  await kasir.getByRole("button", { name: /Konfirmasi Buka Shift/ }).click();
  await kasir.waitForURL("**/pos", { timeout: 20000 });
  ok(true, "Buka shift -> halaman kasir");
  ok((await kasir.getByText(/SHF\//).count()) > 0, "ID Shift otomatis tampil");
  const shiftCodeText = (await kasir.getByText(/SHF\//).first().textContent()).trim();
  ok(await kasir.getByText("Seluruh stok masih 0").isVisible(), "Banner stok 0 tampil");

  // Sign Out diblokir selama shift aktif (PRD v5.4)
  await kasir
    .locator("header")
    .getByRole("button", { name: "Keluar dari akun" })
    .click();
  await kasir.getByText("Tidak Bisa Keluar / Sign Out").waitFor({ timeout: 10000 });
  ok(true, "Sign out diblokir saat shift aktif");
  await kasir.getByRole("button", { name: "Tutup Pemberitahuan" }).click();

  await kasir.goto(BASE + "/stock");
  await kasir.getByText("Ringkasan Stok").waitFor({ timeout: 20000 });
  ok(true, "Dashboard stok per cabang shift aktif tampil");

  // Transfer stok
  await kasir.goto(BASE + "/stock/transfer");
  const previewInvoice = await kasir.locator("#next-invoice").inputValue();
  ok(previewInvoice.startsWith("INV-IN/"), "Preview invoice otomatis di form transfer: " + previewInvoice);
  const qtyInputs = kasir.locator('input[inputmode="numeric"]');
  await qtyInputs.nth(0).fill("5");
  await qtyInputs.nth(1).fill("3");
  await kasir.getByRole("button", { name: /Simpan Transfer Masuk/ }).click();
  await kasir.getByText("Transfer stok masuk berhasil disimpan.").waitFor({ timeout: 20000 });
  ok(true, "Transfer stok masuk tersimpan");

  const invoiceIn = (await kasir.locator("text=/INV-IN\\//").first().textContent()).trim();
  ok(invoiceIn.startsWith("INV-IN/"), "Nomor invoice transfer otomatis: " + invoiceIn);

  // Cetak ulang invoice transfer (.JPEG)
  await kasir.getByRole("button", { name: /Cetak Ulang Invoice/ }).first().click();
  await kasir.getByRole("heading", { name: /Invoice INV-IN/ }).waitFor({ timeout: 20000 });
  const [invoiceJpeg] = await Promise.all([
    kasir.waitForEvent("download", { timeout: 120000 }),
    (async () => {
      await kasir.waitForFunction(
        () => {
          const b = [...document.querySelectorAll("button")].find((x) =>
            (x.textContent || "").includes("Unduh (.JPEG)")
          );
          return Boolean(b && !b.disabled);
        },
        null,
        { timeout: 120000 }
      );
      await kasir.getByRole("button", { name: /Unduh \(\.JPEG\)/ }).click();
    })(),
  ]);
  ok(invoiceJpeg.suggestedFilename().endsWith(".jpeg"), "Invoice transfer .JPEG berhasil diunduh");
  await kasir.locator('[role="dialog"] button[aria-label="Tutup"]').click();

  // Penjualan
  await kasir.goto(BASE + "/pos");
  const firstProduct = kasir.getByRole("button", { name: /MS SALT BREAD COKLAT/ }).first();
  await firstProduct.click();
  await firstProduct.click();
  ok(
    (await kasir.getByText("2 di keranjang").count()) > 0,
    "Stok kartu produk tersinkron real-time dengan keranjang"
  );
  await kasir.getByRole("button", { name: /Tampilkan/ }).click();
  await kasir.getByRole("button", { name: /Bayar Sekarang/ }).click();
  await kasir.getByRole("button", { name: "Uang Pas" }).click();
  await kasir.getByRole("button", { name: /Konfirmasi Pembayaran/ }).click();
  await kasir.getByText("Struk Transaksi").waitFor({ timeout: 20000 });
  const invoiceText = (await kasir.locator("text=/INV-\\d{8}-\\d{3}/").first().textContent()).trim();
  ok(Boolean(invoiceText), "Transaksi berhasil, struk tampil: " + invoiceText);
  await kasir.getByRole("button", { name: "Selesai" }).click();

  await kasir.goto(BASE + "/transactions");
  ok((await kasir.getByText(invoiceText).count()) > 0, "Transaksi muncul di Tab Transaksi shift aktif");

  // Pemakaian multi-item dalam satu invoice
  await kasir.goto(BASE + "/stock/usage");
  const usageValues = await kasir
    .locator('#usage-product option:not([value=""])')
    .evaluateAll((options) => options.map((o) => o.value));
  await kasir.selectOption("#usage-product", usageValues[0]);
  await kasir.getByRole("button", { name: "Tambah Item" }).click();
  await kasir.selectOption("#usage-product", usageValues[1]);
  await kasir.getByRole("button", { name: "Tambah Item" }).click();
  await kasir.getByRole("button", { name: "Tester / Sample" }).click();
  await kasir.fill("#usage-note", "Tester pelanggan E2E");
  await kasir.getByRole("button", { name: /Simpan Pemakaian/ }).click();
  await kasir.getByText(/Pemakaian barang berhasil dicatat \(INV-OUT\//).waitFor({ timeout: 20000 });
  ok(true, "Pemakaian multi-item per invoice tersimpan");

  // Tutup shift 1 -> buat 1 selisih opname, isi pop-up keterangan, lalu modal laporan 3 bagian
  await kasir.goto(BASE + "/shift/close");
  await kasir.fill("#actual-modal", "100000");
  await kasir.fill("#actual-sales", "50000");
  const firstPhysical = kasir.locator('[id^="physical-"]').first();
  const physicalValue = Number(await firstPhysical.inputValue());
  await firstPhysical.fill(String(physicalValue + 1));
  await kasir.getByRole("button", { name: /Selesaikan & Tutup Shift/ }).click();
  await kasir.getByRole("button", { name: /Isi Keterangan Selisih/ }).click();
  await kasir.getByText("Keterangan Selisih Stok Opname").waitFor({ timeout: 10000 });
  ok(true, "Pop-up keterangan selisih opname muncul");
  await kasir.locator('[id^="variance-note-"]').first().fill("Selisih hitung E2E");
  await kasir
    .locator('[role="dialog"]')
    .getByRole("button", { name: /Selesaikan & Tutup Shift/ })
    .click();
  await kasir.waitForURL(/select-branch\?report=/, { timeout: 30000 });
  ok(true, "Tutup shift selesai, layar kembali ke Buka Shift + modal laporan");
  // Tunggu render bagian 1 selesai (tombol unduh aktif) sebelum menutup modal.
  try {
    await kasir.waitForFunction(
      () => {
        const button = [...document.querySelectorAll("button")].find((b) =>
          (b.textContent || "").includes("Unduh Bagian 1")
        );
        return Boolean(button && !button.disabled);
      },
      null,
      { timeout: 180000 }
    );
  } catch {
    const dialogText = await kasir
      .locator('[role="dialog"]')
      .innerText()
      .catch(() => "(tidak ada dialog)");
    console.log("DIAGNOSTIC DIALOG TAIL:\n" + dialogText.slice(-600));
    console.log("ERRORS:", errors);
    console.log("LIHAT LAPORAN COUNT:", await kasir.getByRole("button", { name: /Lihat Laporan/ }).count());
    console.log(
      "BODY TAIL:\n" + (await kasir.locator("body").innerText()).slice(-500)
    );
    throw new Error("Capture Bagian 1 tidak selesai di alur kasir");
  }
  ok(true, "Modal laporan 3 bagian siap (bagian 1 ter-render)");
  ok(
    (await kasir.getByRole("button", { name: /4\. Produk & Bayar/ }).count()) > 0,
    "Tab Bagian 4 (Produk & Cara Bayar) tersedia"
  );
  ok(
    (await kasir.getByText("Rincian Sales per Kategori").count()) > 0,
    "Bagian 2 memuat rincian sales per kategori"
  );
  await kasir.locator('[role="dialog"] button[aria-label="Tutup"]').click({ timeout: 60000 });

  // ================= KASIR : SHIFT 2 + KOREKSI STOK =================
  await kasir.locator('button:not([disabled]):has-text("Buka Shift di Cabang Ini")').first().click();
  await kasir.fill("#openingCash", "50000");
  await kasir.getByRole("button", { name: /Konfirmasi Buka Shift/ }).click();
  await kasir.waitForURL("**/pos", { timeout: 20000 });

  await kasir.goto(BASE + "/stock/transfer");
  await kasir.locator('input[inputmode="numeric"]').nth(0).fill("5");
  await kasir.getByRole("button", { name: /Simpan Transfer Masuk/ }).click();
  await kasir.getByText("Transfer stok masuk berhasil disimpan.").waitFor({ timeout: 20000 });

  await kasir.getByRole("button", { name: /Ajukan Edit/ }).first().click();
  await kasir.locator('div[role="dialog"] input[inputmode="numeric"]').fill("3");
  await kasir.locator('div[role="dialog"] textarea').fill("Salah input kuantitas barang datang");
  await kasir.getByRole("button", { name: /Kirim Pengajuan/ }).click();
  await kasir.getByRole("button", { name: /Kirim Pengajuan/ }).waitFor({ state: "hidden", timeout: 20000 });
  ok(true, "Kasir mengajukan edit riwayat transfer");

  await kasir.goto(BASE + "/shift/close");
  ok(
    (await kasir.getByText(/Tutup shift diblokir/).count()) > 0,
    "Tutup shift terblokir selama pengajuan pending"
  );
  ok(
    await kasir.getByRole("button", { name: /Selesaikan & Tutup Shift/ }).isDisabled(),
    "Tombol tutup shift disabled saat pending"
  );

  const adminCtx2 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const admin2 = await adminCtx2.newPage();
  watch(admin2, "ADMIN2");
  await login(admin2, "Teddy", "1234");
  await admin2.waitForURL("**/dashboard", { timeout: 20000 });

  // Filter ID Shift di Tab Laporan
  await admin2.goto(BASE + "/reports");
  const shiftOptionValue = await admin2
    .locator("#shift-filter option")
    .evaluateAll(
      (options, code) =>
        options.find((o) => (o.textContent || "").includes(code))?.value ?? "",
      shiftCodeText
    );
  ok(Boolean(shiftOptionValue), "Opsi Filter ID Shift tersedia di Tab Laporan");
  await admin2.selectOption("#shift-filter", shiftOptionValue);
  await admin2.getByRole("button", { name: /Terapkan/ }).click();
  await admin2.getByText("Filter ID Shift aktif:").waitFor({ timeout: 20000 });
  ok(
    (await admin2.getByText(shiftCodeText).count()) > 0,
    "Filter ID Shift aktif menampilkan shift terpilih"
  );

  await admin2.goto(BASE + "/notifications");
  await admin2.getByRole("button", { name: /Setujui/ }).first().click();
  await admin2.getByText("Pengajuan disetujui dan stok diperbarui.").waitFor({ timeout: 20000 });
  ok(true, "Teddy menyetujui koreksi stok");

  await admin2.getByRole("button", { name: /Verifikasi Selisih Opname/ }).first().click();
  await admin2.getByText("Selisih opname berhasil diverifikasi.").waitFor({ timeout: 20000 });
  ok(true, "Teddy memverifikasi selisih opname");

  // Koreksi cabang shift aktif
  await admin2.goto(BASE + "/transactions");
  await admin2.getByRole("button", { name: /Pindahkan Cabang/ }).first().click();
  await admin2.getByText("Pindahkan Cabang Shift Aktif?").waitFor({ timeout: 10000 });
  const targetValue = await admin2
    .locator('#move-target option:not([disabled]):not([value=""])')
    .first()
    .getAttribute("value");
  await admin2.selectOption("#move-target", targetValue);
  await admin2.getByRole("button", { name: /Pindahkan Sekarang/ }).click();
  await admin2.getByText(/dipindahkan dari/).waitFor({ timeout: 20000 });
  ok(true, "Teddy memindahkan cabang shift aktif");
  await adminCtx2.close();

  // Stok di cabang tujuan harus persis stok shift hasil koreksi (3 pcs),
  // bukan sisa stok lama cabang tujuan + stok shift.
  await kasir.goto(BASE + "/pos");
  ok(
    (await kasir.getByText("Stok: 3").count()) > 0,
    "Stok di cabang tujuan sesuai setelah pindah cabang"
  );

  await kasir.goto(BASE + "/shift/close");
  ok(
    (await kasir.getByText(/Tutup shift diblokir/).count()) === 0,
    "Blokir tutup shift hilang setelah approval"
  );
  await kasir.fill("#actual-modal", "50000");
  await kasir.fill("#actual-sales", "0");
  await kasir.getByRole("button", { name: /Selesaikan & Tutup Shift/ }).click();
  await kasir
    .locator('[role="dialog"]')
    .getByRole("button", { name: /Selesaikan & Tutup Shift/ })
    .click();
  await kasir.waitForURL(/select-branch\?report=/, { timeout: 30000 });
  ok(true, "Shift 2 ditutup setelah koreksi stok disetujui");

  await kasirCtx.close();
  await browser.close();

  if (errors.length > 0) {
    console.log("\nBrowser errors yang tertangkap:");
    for (const e of errors) console.log("- " + e);
  } else {
    console.log("\nTidak ada browser error.");
  }
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
