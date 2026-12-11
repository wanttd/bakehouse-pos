"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CloudOff, Minus, PackagePlus, Plus, RefreshCw, Search, Save } from "lucide-react";
import { saveTransferAction, type StockState } from "@/app/actions/stock";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Alert, Badge } from "@/components/ui/card";
import { formatRupiah } from "@/lib/safe-number";

type Product = { id: string; name: string; category: string; price: number; stock: number };
type QueuedTransfer = {
  id: string;
  items: { productId: string; qty: number }[];
  createdAt: string;
};

const QUEUE_KEY = "ms-pos-transfer-queue-v1";

function readQueue(): QueuedTransfer[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    return raw ? (JSON.parse(raw) as QueuedTransfer[]) : [];
  } catch {
    return [];
  }
}

function writeQueue(queue: QueuedTransfer[]) {
  localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
}

export function TransferClient({
  products,
  nextInvoiceNo,
}: {
  products: Product[];
  nextInvoiceNo: string;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [qty, setQty] = useState<Record<string, number>>({});
  const [state, setState] = useState<StockState>({});
  const [queue, setQueue] = useState<QueuedTransfer[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    setQueue(readQueue());
  }, []);

  const queuedByProduct = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of queue) {
      for (const item of entry.items) {
        map.set(item.productId, (map.get(item.productId) ?? 0) + item.qty);
      }
    }
    return map;
  }, [queue]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => !q || p.name.toLowerCase().includes(q));
  }, [products, query]);

  const totalQty = Object.values(qty).reduce((a, b) => a + (Number(b) || 0), 0);

  function setProductQty(id: string, value: number) {
    setQty((prev) => ({ ...prev, [id]: Math.max(0, Math.trunc(value) || 0) }));
  }

  function enqueue() {
    const items = Object.entries(qty)
      .filter(([, q]) => q > 0)
      .map(([productId, q]) => ({ productId, qty: q }));
    if (items.length === 0) {
      setState({ error: "Isi minimal 1 produk dengan kuantitas masuk minimal 1." });
      return;
    }
    const entry: QueuedTransfer = {
      id: `${Date.now()}`,
      items,
      createdAt: new Date().toISOString(),
    };
    const next = [entry, ...queue];
    writeQueue(next);
    setQueue(next);
    setQty({});
    setState({
      success:
        "Koneksi bermasalah: transfer disimpan di antrean offline perangkat dan akan disinkronkan saat online.",
    });
  }

  function submit() {
    setState({});
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      enqueue();
      return;
    }

    startTransition(async () => {
      const fd = new FormData();
      for (const [id, q] of Object.entries(qty)) {
        if (q > 0) fd.set(`qty_${id}`, String(q));
      }
      try {
        const res = await saveTransferAction({}, fd);
        if (res.success) {
          setQty({});
          setState(res);
          router.refresh();
        } else {
          setState(res);
        }
      } catch {
        enqueue();
      }
    });
  }

  async function syncQueue() {
    if (queue.length === 0) return;
    setSyncing(true);
    const remaining: QueuedTransfer[] = [];
    let synced = 0;
    for (const entry of queue) {
      const fd = new FormData();
      for (const item of entry.items) fd.set(`qty_${item.productId}`, String(item.qty));
      try {
        const res = await saveTransferAction({}, fd);
        if (res.success) synced += 1;
        else remaining.push(entry);
      } catch {
        remaining.push(entry);
      }
    }
    writeQueue(remaining);
    setQueue(remaining);
    setSyncing(false);
    setState({
      success: `${synced} transfer offline berhasil disinkronkan.`,
      error: remaining.length > 0 ? `${remaining.length} transfer masih menunggu koneksi.` : undefined,
    });
    router.refresh();
  }

  return (
    <div className="space-y-3">
      {queue.length > 0 ? (
        <div className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-800 sm:flex-row sm:items-center sm:justify-between">
          <span className="inline-flex items-start gap-2">
            <CloudOff className="mt-0.5 h-4 w-4 shrink-0" />
            {queue.length} transfer tersimpan offline di perangkat ini.
          </span>
          <Button type="button" size="sm" variant="outline" onClick={syncQueue} disabled={syncing}>
            <RefreshCw className={`h-4 w-4 shrink-0 ${syncing ? "animate-spin" : ""}`} />
            {syncing ? "Sinkron..." : "Sinkronkan"}
          </Button>
        </div>
      ) : null}

      <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <Label htmlFor="next-invoice" className="mb-0">
                No. Invoice Otomatis
              </Label>
              <span className="shrink-0 rounded-full bg-brand-100 px-2 py-0.5 text-[10px] font-bold text-brand-700">
                OTOMATIS
              </span>
            </div>
            <Input
              id="next-invoice"
              value={nextInvoiceNo}
              readOnly
              className="font-mono text-xs text-stone-600"
            />
          </div>
          <div className="flex items-end">
            <div className="w-full rounded-xl bg-stone-50 px-3 py-2 text-sm">
              <span className="text-stone-500">Total masuk: </span>
              <span className="font-semibold text-stone-900">{totalQty} pcs</span>
            </div>
          </div>
        </div>

        <div className="relative mt-3">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 shrink-0 -translate-y-1/2 text-stone-400" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari produk..."
            className="pl-11"
          />
        </div>

        <div className="mt-3 divide-y divide-stone-100">
          {filtered.map((product) => {
            const queued = queuedByProduct.get(product.id) ?? 0;
            const displayStock = product.stock + queued;
            return (
              <div
                key={product.id}
                className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:gap-2"
              >
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-sm font-medium leading-snug text-stone-900">
                    {product.name}
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-stone-500">
                    <span>{formatRupiah(product.price ?? 0)}</span>
                    <Badge
                      className={
                        displayStock > 0
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : "border-stone-200 bg-stone-50 text-stone-500"
                      }
                    >
                      Stok: {displayStock}
                    </Badge>
                    {queued > 0 ? (
                      <span className="text-amber-600">+{queued} offline</span>
                    ) : null}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1 self-end sm:self-auto">
                  <button
                    type="button"
                    onClick={() => setProductQty(product.id, (qty[product.id] ?? 0) - 1)}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-50"
                    aria-label="Kurangi"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <Input
                    inputMode="numeric"
                    value={qty[product.id] ?? ""}
                    onChange={(e) =>
                      setProductQty(product.id, Number(e.target.value.replace(/\D/g, "")))
                    }
                    placeholder="0"
                    className="h-10 w-14 px-1 text-center"
                  />
                  <button
                    type="button"
                    onClick={() => setProductQty(product.id, (qty[product.id] ?? 0) + 1)}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-50"
                    aria-label="Tambah"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {state.error ? <Alert tone="error" className="mt-3">{state.error}</Alert> : null}
        {state.success ? <Alert tone="success" className="mt-3">{state.success}</Alert> : null}

        <Button
          type="button"
          size="lg"
          className="mt-4 w-full"
          onClick={submit}
          disabled={pending}
        >
          <Save className="h-5 w-5 shrink-0" />
          {pending ? "Menyimpan..." : "Simpan Transfer Masuk"}
        </Button>
      </div>
    </div>
  );
}
