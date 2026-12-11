"use client";

import { useEffect, useState } from "react";
import { formatDateTime } from "@/lib/format";
import { formatRupiah } from "@/lib/safe-number";
import { displayWhatsapp } from "@/lib/whatsapp";
import { DIVIDER_STYLE } from "@/lib/constants";

export type ReceiptConfigData = {
  paperWidth: number;
  dividerStyle: string;
  fontSize: string;
  showLogo: boolean;
  logoUrl: string | null;
  headerTitle: string;
  headerSubtitle: string | null;
  showBranchAddress: boolean;
  showBranchPhone: boolean;
  showInvoiceNo: boolean;
  showCashier: boolean;
  showCustomerWa: boolean;
  showPaymentMethod: boolean;
  showItemCount: boolean;
  footerMessage: string;
  socialMedia: string | null;
  showQr: boolean;
  qrUrl: string | null;
};

export type ReceiptData = {
  invoiceNo: string;
  createdAt: Date | string;
  branch: { name: string; address?: string | null; phone?: string | null };
  cashierName: string;
  customerWhatsapp?: string | null;
  items: { productName: string; qty: number; unitPrice: number; subtotal: number }[];
  subtotal: number;
  discountTotal: number;
  discountLabel?: string | null;
  total: number;
  paymentMethod: string;
  paidAmount: number;
  changeAmount: number;
  qrisRef?: string | null;
};

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <span className="shrink-0">{label}</span>
      <span className="min-w-0 break-words text-right">{value}</span>
    </div>
  );
}

export function ReceiptView({
  config,
  data,
}: {
  config: ReceiptConfigData;
  data: ReceiptData;
}) {
  const [qr, setQr] = useState<string | null>(null);
  const width = config.paperWidth === 80 ? 320 : 260;
  const chars = config.paperWidth === 80 ? 48 : 32;
  const compact = config.fontSize === "COMPACT";
  const divider = (DIVIDER_STYLE[config.dividerStyle] ?? DIVIDER_STYLE.DASH).slice(0, chars);
  const base = compact ? "text-[10px]" : config.paperWidth === 80 ? "text-[12px]" : "text-[11px]";

  useEffect(() => {
    let cancelled = false;
    if (config.showQr && config.qrUrl) {
      import("qrcode")
        .then((mod) => mod.toDataURL(config.qrUrl as string, { width: 120, margin: 1 }))
        .then((url) => {
          if (!cancelled) setQr(url);
        })
        .catch(() => setQr(null));
    } else {
      setQr(null);
    }
    return () => {
      cancelled = true;
    };
  }, [config.showQr, config.qrUrl]);

  const itemCount = data.items.reduce((acc, i) => acc + i.qty, 0);

  return (
    <div
      className="bg-white text-black"
      style={{
        width,
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
      }}
    >
      <div className={`space-y-1 ${base} leading-snug`}>
        <div className="space-y-0.5 text-center">
          {config.showLogo ? (
            config.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={config.logoUrl}
                alt="Logo"
                className="mx-auto max-h-16 max-w-[70%] object-contain"
                style={{ filter: "grayscale(1)" }}
              />
            ) : null
          ) : null}
          <p className="text-[1.15em] font-bold tracking-wide">{config.headerTitle}</p>
          {config.headerSubtitle ? <p>{config.headerSubtitle}</p> : null}
          <p className="font-semibold">{data.branch.name}</p>
          {config.showBranchAddress && data.branch.address ? <p>{data.branch.address}</p> : null}
          {config.showBranchPhone && data.branch.phone ? <p>Telp: {data.branch.phone}</p> : null}
        </div>

        <pre className="overflow-hidden whitespace-nowrap text-center font-mono leading-tight">{divider}</pre>

        <div className="space-y-0.5">
          {config.showInvoiceNo ? <Row label="No. Struk" value={data.invoiceNo} /> : null}
          <Row label="Tanggal" value={formatDateTime(data.createdAt)} />
          {config.showCashier ? <Row label="Kasir" value={data.cashierName} /> : null}
          {config.showCustomerWa && data.customerWhatsapp ? (
            <Row label="No. WA" value={displayWhatsapp(data.customerWhatsapp)} />
          ) : null}
        </div>

        <pre className="overflow-hidden whitespace-nowrap text-center font-mono leading-tight">
          {(DIVIDER_STYLE.DASH ?? "").slice(0, chars)}
        </pre>

        <div className="space-y-1">
          {data.items.map((item, index) => (
            <div key={index}>
              <p className="break-words font-semibold">{item.productName}</p>
              <div className="flex justify-between gap-2">
                <span>
                  {item.qty} x {formatRupiah(item.unitPrice).replace("Rp ", "")}
                </span>
                <span>{formatRupiah(item.subtotal).replace("Rp ", "")}</span>
              </div>
            </div>
          ))}
          {data.items.length === 0 ? <p className="text-center">-</p> : null}
        </div>

        <pre className="overflow-hidden whitespace-nowrap text-center font-mono leading-tight">
          {(DIVIDER_STYLE.DASH ?? "").slice(0, chars)}
        </pre>

        <div className="space-y-0.5">
          {config.showItemCount ? <Row label="Total Item" value={`${itemCount} pcs`} /> : null}
          <Row label="Subtotal" value={formatRupiah(data.subtotal).replace("Rp ", "")} />
          {data.discountTotal > 0 ? (
            <Row
              label={`Diskon${data.discountLabel ? ` (${data.discountLabel})` : ""}`}
              value={"-" + formatRupiah(data.discountTotal).replace("Rp ", "")}
            />
          ) : null}
          <div className="flex items-baseline justify-between gap-2 font-bold">
            <span>TOTAL</span>
            <span>{formatRupiah(data.total).replace("Rp ", "")}</span>
          </div>
          {config.showPaymentMethod ? (
            <>
              <Row
                label={`Bayar (${data.paymentMethod})`}
                value={formatRupiah(data.paidAmount).replace("Rp ", "")}
              />
              <Row label="Kembali" value={formatRupiah(data.changeAmount).replace("Rp ", "")} />
              {data.qrisRef ? <Row label="Ref QRIS" value={data.qrisRef} /> : null}
            </>
          ) : null}
        </div>

        <pre className="overflow-hidden whitespace-nowrap text-center font-mono leading-tight">{divider}</pre>

        <div className="space-y-0.5 text-center">
          {config.footerMessage.split("\n").map((line, i) => (
            <p key={i}>{line || "\u00A0"}</p>
          ))}
          {config.socialMedia ? <p>{config.socialMedia}</p> : null}
          {config.showQr && qr ? (
            <div className="flex justify-center pt-1">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qr} alt="QR" className="h-[90px] w-[90px]" />
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
