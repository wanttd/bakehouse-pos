"use client";

import { useState, useTransition } from "react";
import { Check, RotateCcw, Save } from "lucide-react";
import { saveReceiptConfigAction, type SettingsState } from "@/app/actions/settings";
import { ReceiptView, type ReceiptConfigData } from "@/components/receipt/receipt-view";
import { Button } from "@/components/ui/button";
import { Alert, Card } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";
import type { ReceiptFormData } from "./settings-client";

const DEFAULTS: ReceiptFormData = {
  paperWidth: 58,
  dividerStyle: "DASH",
  fontSize: "NORMAL",
  showLogo: false,
  logoUrl: null,
  headerTitle: "MALANG STRUDEL BAKEHOUSE",
  headerSubtitle: "Oleh-Oleh Khas Malang",
  showBranchAddress: true,
  showBranchPhone: true,
  showInvoiceNo: true,
  showCashier: true,
  showCustomerWa: true,
  showPaymentMethod: true,
  showItemCount: true,
  footerMessage: "Terima Kasih Atas Kunjungan Anda\nOleh-Oleh Khas Malang",
  socialMedia: "IG: @malangstrudel",
  showQr: false,
  qrUrl: null,
};

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex min-h-9 items-center gap-2 text-sm text-stone-700">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 shrink-0 rounded border-stone-300 accent-brand-600"
      />
      <span>{label}</span>
    </label>
  );
}

export function ReceiptSettings({ initial }: { initial: ReceiptFormData }) {
  const [form, setForm] = useState<ReceiptFormData>(initial);
  const [state, setState] = useState<SettingsState>({});
  const [pending, startTransition] = useTransition();

  function set<K extends keyof ReceiptFormData>(key: K, value: ReceiptFormData[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function submit() {
    const fd = new FormData();
    fd.set("paperWidth", String(form.paperWidth));
    fd.set("dividerStyle", form.dividerStyle);
    fd.set("fontSize", form.fontSize);
    fd.set("headerTitle", form.headerTitle);
    fd.set("headerSubtitle", form.headerSubtitle ?? "");
    fd.set("logoUrl", form.logoUrl ?? "");
    fd.set("footerMessage", form.footerMessage);
    fd.set("socialMedia", form.socialMedia ?? "");
    fd.set("qrUrl", form.qrUrl ?? "");
    for (const key of [
      "showLogo",
      "showBranchAddress",
      "showBranchPhone",
      "showInvoiceNo",
      "showCashier",
      "showCustomerWa",
      "showPaymentMethod",
      "showItemCount",
      "showQr",
    ] as const) {
      fd.set(key, form[key] ? "true" : "false");
    }
    startTransition(async () => {
      const res = await saveReceiptConfigAction({}, fd);
      setState(res);
    });
  }

  const previewConfig: ReceiptConfigData = {
    ...form,
    logoUrl: form.logoUrl || null,
    headerSubtitle: form.headerSubtitle || null,
    socialMedia: form.socialMedia || null,
    qrUrl: form.qrUrl || null,
  };

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
      <Card className="space-y-4 p-4">
        <div>
          <p className="text-sm font-semibold text-stone-900">Ukuran Kertas & Tipografi</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            <div>
              <Label htmlFor="paperWidth">Lebar Kertas</Label>
              <select
                id="paperWidth"
                value={form.paperWidth}
                onChange={(e) => set("paperWidth", Number(e.target.value))}
                className="h-11 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm"
              >
                <option value={58}>58mm (32 karakter)</option>
                <option value={80}>80mm (48 karakter)</option>
              </select>
            </div>
            <div>
              <Label htmlFor="dividerStyle">Gaya Pemisah</Label>
              <select
                id="dividerStyle"
                value={form.dividerStyle}
                onChange={(e) => set("dividerStyle", e.target.value)}
                className="h-11 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm"
              >
                <option value="DASH">Garis putus-putus (----)</option>
                <option value="DOUBLE">Garis ganda (====)</option>
                <option value="STAR">Bintang (****)</option>
              </select>
            </div>
            <div>
              <Label htmlFor="fontSize">Ukuran Font</Label>
              <select
                id="fontSize"
                value={form.fontSize}
                onChange={(e) => set("fontSize", e.target.value)}
                className="h-11 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm"
              >
                <option value="NORMAL">Normal</option>
                <option value="COMPACT">Compact</option>
              </select>
            </div>
          </div>
        </div>

        <div className="border-t border-stone-100 pt-3">
          <p className="text-sm font-semibold text-stone-900">Header & Identitas Toko</p>
          <div className="mt-2 space-y-2">
            <Toggle label="Tampilkan Logo Brand (monokrom)" checked={form.showLogo} onChange={(v) => set("showLogo", v)} />
            {form.showLogo ? (
              <div>
                <Label htmlFor="logoUrl">URL Logo (PNG/JPG/SVG)</Label>
                <Input
                  id="logoUrl"
                  value={form.logoUrl ?? ""}
                  onChange={(e) => set("logoUrl", e.target.value)}
                  placeholder="https://..."
                />
              </div>
            ) : null}
            <div>
              <Label htmlFor="headerTitle">Judul Utama Header</Label>
              <Input
                id="headerTitle"
                value={form.headerTitle}
                onChange={(e) => set("headerTitle", e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="headerSubtitle">Sub-judul / Tagline (opsional)</Label>
              <Input
                id="headerSubtitle"
                value={form.headerSubtitle ?? ""}
                onChange={(e) => set("headerSubtitle", e.target.value)}
              />
            </div>
            <div className="flex flex-wrap gap-4">
              <Toggle
                label="Tampilkan alamat cabang"
                checked={form.showBranchAddress}
                onChange={(v) => set("showBranchAddress", v)}
              />
              <Toggle
                label="Tampilkan telepon cabang"
                checked={form.showBranchPhone}
                onChange={(v) => set("showBranchPhone", v)}
              />
            </div>
          </div>
        </div>

        <div className="border-t border-stone-100 pt-3">
          <p className="text-sm font-semibold text-stone-900">Visibilitas Informasi Transaksi</p>
          <div className="mt-2 grid gap-1 sm:grid-cols-2">
            <Toggle label="Nomor struk (INV-...)" checked={form.showInvoiceNo} onChange={(v) => set("showInvoiceNo", v)} />
            <Toggle label="Nama kasir" checked={form.showCashier} onChange={(v) => set("showCashier", v)} />
            <Toggle
              label="Nomor WhatsApp pelanggan"
              checked={form.showCustomerWa}
              onChange={(v) => set("showCustomerWa", v)}
            />
            <Toggle
              label="Metode bayar & kembalian"
              checked={form.showPaymentMethod}
              onChange={(v) => set("showPaymentMethod", v)}
            />
            <Toggle label="Total item terjual" checked={form.showItemCount} onChange={(v) => set("showItemCount", v)} />
          </div>
        </div>

        <div className="border-t border-stone-100 pt-3">
          <p className="text-sm font-semibold text-stone-900">Footer & Info Promo</p>
          <div className="mt-2 space-y-2">
            <div>
              <Label htmlFor="footerMessage">Pesan Ucapan (multi-baris)</Label>
              <Textarea
                id="footerMessage"
                value={form.footerMessage}
                onChange={(e) => set("footerMessage", e.target.value)}
                rows={3}
              />
            </div>
            <div>
              <Label htmlFor="socialMedia">Info Sosial Media / Kontak</Label>
              <Input
                id="socialMedia"
                value={form.socialMedia ?? ""}
                onChange={(e) => set("socialMedia", e.target.value)}
                placeholder="IG: @malangstrudel"
              />
            </div>
            <Toggle label="Tampilkan QR Code di bawah struk" checked={form.showQr} onChange={(v) => set("showQr", v)} />
            {form.showQr ? (
              <div>
                <Label htmlFor="qrUrl">Tautan QR (Instagram/Website/Ulasan)</Label>
                <Input
                  id="qrUrl"
                  value={form.qrUrl ?? ""}
                  onChange={(e) => set("qrUrl", e.target.value)}
                  placeholder="https://instagram.com/malangstrudel"
                />
              </div>
            ) : null}
          </div>
        </div>

        {state.error ? <Alert tone="error">{state.error}</Alert> : null}
        {state.ok ? <Alert tone="success">{state.message}</Alert> : null}

        <div className="flex flex-col gap-2 border-t border-stone-100 pt-3 sm:flex-row">
          <Button type="button" onClick={submit} disabled={pending} className="flex-1">
            <Save className="h-4 w-4 shrink-0" />
            {pending ? "Menyimpan..." : "Simpan Pengaturan"}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setForm(DEFAULTS);
              setState({});
            }}
          >
            <RotateCcw className="h-4 w-4 shrink-0" />
            Kembalikan ke Default
          </Button>
        </div>
      </Card>

      <div className="xl:sticky xl:top-20">
        <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-stone-500">
          <Check className="h-3.5 w-3.5" />
          Live Preview
        </p>
        <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-stone-100 p-3">
          <div className="mx-auto w-fit bg-white p-2 shadow-sm">
            <ReceiptView
              config={previewConfig}
              data={{
                invoiceNo: "INV-20261210-001",
                createdAt: new Date(),
                branch: {
                  name: "Malang - Soekarno Hatta",
                  address: "Jl. Soekarno Hatta, Malang",
                  phone: "0341-000001",
                },
                cashierName: "Siti Aminah",
                customerWhatsapp: "6281234567890",
                items: [
                  { productName: "MS SOURDOUGH COKLAT", qty: 2, unitPrice: 25000, subtotal: 50000 },
                  { productName: "MS SALT BREAD GARLIC BUTTER", qty: 1, unitPrice: 24000, subtotal: 24000 },
                ],
                subtotal: 74000,
                discountTotal: 4000,
                discountLabel: "Promo Akhir Tahun",
                total: 70000,
                paymentMethod: "CASH",
                paidAmount: 100000,
                changeAmount: 30000,
                qrisRef: null,
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
