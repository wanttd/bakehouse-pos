"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, MessageCircle, Printer, Send, XCircle } from "lucide-react";
import { ReceiptView, type ReceiptConfigData, type ReceiptData } from "./receipt-view";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Alert } from "@/components/ui/card";
import { PrintPortal } from "@/components/print-portal";
import { nodeToJpegBlob, downloadBlob } from "@/lib/capture";
import { isValidWhatsapp, normalizeWhatsapp, displayWhatsapp } from "@/lib/whatsapp";
import { logReceiptSendAction } from "@/app/actions/receipt";
import { formatRupiah } from "@/lib/safe-number";

export function ReceiptModal({
  open,
  onClose,
  config,
  data,
  branchId,
  transactionId,
  onSent,
}: {
  open: boolean;
  onClose: () => void;
  config: ReceiptConfigData;
  data: ReceiptData;
  branchId: string;
  transactionId?: string;
  onSent?: () => void;
}) {
  const router = useRouter();
  const receiptRef = useRef<HTMLDivElement>(null);
  const [wa, setWa] = useState(data.customerWhatsapp ?? "");
  const [error, setError] = useState("");
  const [status, setStatus] = useState<"idle" | "working" | "sent" | "error">("idle");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (open) {
      setWa(data.customerWhatsapp ?? "");
      setError("");
      setStatus("idle");
      setMessage("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, data.invoiceNo]);

  async function handleSendWhatsapp() {
    if (!isValidWhatsapp(wa)) {
      setError("Nomor WhatsApp tidak valid. Masukkan 9-15 digit, contoh 08xx atau 628xx.");
      return;
    }
    const node = receiptRef.current;
    if (!node) return;

    setError("");
    setStatus("working");
    setMessage("");

    const normalized = normalizeWhatsapp(wa);
    const waMessage = `Struk ${data.invoiceNo} - ${config.headerTitle}\nTotal: ${formatRupiah(
      data.total
    )}\nTerima kasih telah berbelanja.`;

    // Buka ruang chat WhatsApp lebih dulu (masih dalam gesture klik) agar tidak diblokir popup blocker.
    window.open(
      `https://wa.me/${normalized}?text=${encodeURIComponent(waMessage)}`,
      "_blank",
      "noopener,noreferrer"
    );

    try {
      const blob = await nodeToJpegBlob(node, 0.95);
      downloadBlob(blob, `Struk-${data.invoiceNo}.jpeg`);

      const res = await logReceiptSendAction({
        transactionId,
        branchId,
        whatsapp: wa,
        total: data.total,
        productName: data.items[0]?.productName,
      });

      if (res.ok) {
        setStatus("sent");
        setMessage(
          `Struk .jpeg diunduh & ruang chat WhatsApp dibuka untuk ${displayWhatsapp(wa)}. Lampirkan file struk di chat.`
        );
        router.refresh();
        onSent?.();
      } else {
        setStatus("error");
        setMessage(res.error ?? "Gagal mencatat pengiriman struk.");
      }
    } catch {
      setStatus("error");
      setMessage("Gagal membuat gambar struk. Coba lagi.");
    }
  }

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title="Struk Transaksi"
        description={data.invoiceNo}
      >
        <div className="space-y-4">
          <div className="flex justify-center rounded-2xl bg-stone-100 p-3">
            <div ref={receiptRef} className="w-fit bg-white p-2 shadow-sm">
              <ReceiptView config={config} data={data} />
            </div>
          </div>

          <div className="rounded-2xl border border-stone-200 p-3">
            <Label htmlFor="wa-number">Nomor WhatsApp Pelanggan (wajib untuk kirim .jpeg)</Label>
            <div className="relative">
              <MessageCircle className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 shrink-0 -translate-y-1/2 text-emerald-600" />
              <span className="pointer-events-none absolute left-11 top-1/2 -translate-y-1/2 text-sm text-stone-400">
                +62
              </span>
              <Input
                id="wa-number"
                className="pl-[78px]"
                inputMode="tel"
                placeholder="8123456789"
                value={wa.replace(/^62/, "").replace(/^0/, "")}
                onChange={(e) => {
                  let digits = e.target.value.replace(/\D/g, "");
                  if (digits.startsWith("62")) digits = digits.slice(2);
                  else if (digits.startsWith("0")) digits = digits.slice(1);
                  setWa("62" + digits);
                }}
              />
            </div>
            <p className="mt-1 text-xs text-stone-500">
              Tersimpan otomatis ke database Customer milik Teddy.
            </p>
            {error ? <Alert tone="error" className="mt-2">{error}</Alert> : null}
            {message ? (
              <Alert tone={status === "sent" ? "success" : "error"} className="mt-2">
                {message}
              </Alert>
            ) : null}
            <Button
              type="button"
              className="mt-3 w-full bg-emerald-600 hover:bg-emerald-700"
              onClick={handleSendWhatsapp}
              disabled={status === "working"}
            >
              {status === "working" ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
              ) : status === "sent" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : status === "error" ? (
                <XCircle className="h-4 w-4 shrink-0" />
              ) : (
                <Send className="h-4 w-4 shrink-0" />
              )}
              {status === "working" ? "Membuat .jpeg..." : "Kirim Struk .jpeg ke WhatsApp Tujuan"}
            </Button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" onClick={() => window.print()}>
              <Printer className="h-4 w-4 shrink-0" />
              Cetak Struk
            </Button>
            <Button type="button" variant="secondary" onClick={onClose}>
              Selesai
            </Button>
          </div>
        </div>
      </Modal>

      <PrintPortal>
        <div className="print-area hidden print:block">
          <ReceiptView config={config} data={data} />
        </div>
      </PrintPortal>
    </>
  );
}
