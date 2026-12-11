export type PaymentItemRow = {
  productId: string;
  productName: string;
  qty: number;
  gross: number;
  discount: number;
  net: number;
};

export type PaymentGroup = {
  method: string;
  txCount: number;
  items: PaymentItemRow[];
  subtotalGross: number;
  subtotalDiscount: number;
  subtotalNet: number;
};

type TxLike = {
  paymentMethod: string;
  subtotal: number;
  discountTotal: number;
  items: {
    productId: string;
    productName: string;
    qty: number;
    unitPrice: number;
    subtotal: number;
  }[];
};

export function groupSalesByPayment(transactions: TxLike[]): PaymentGroup[] {
  const groups = new Map<string, { txCount: number; items: Map<string, PaymentItemRow> }>();

  for (const tx of transactions) {
    const method = tx.paymentMethod || "LAINNYA";
    const group = groups.get(method) ?? { txCount: 0, items: new Map<string, PaymentItemRow>() };
    group.txCount += 1;

    const subtotal = Number.isFinite(tx.subtotal) ? tx.subtotal : 0;
    const discountTotal = Number.isFinite(tx.discountTotal) ? tx.discountTotal : 0;

    for (const item of tx.items) {
      const qty = Number.isFinite(item.qty) ? item.qty : 0;
      const itemGross = Number.isFinite(item.subtotal)
        ? item.subtotal
        : (Number.isFinite(item.unitPrice) ? item.unitPrice : 0) * qty;
      const share = subtotal > 0 ? itemGross / subtotal : 0;
      const itemDiscount = Math.round(discountTotal * share);

      const prev = group.items.get(item.productId) ?? {
        productId: item.productId,
        productName: item.productName,
        qty: 0,
        gross: 0,
        discount: 0,
        net: 0,
      };
      prev.qty += qty;
      prev.gross += itemGross;
      prev.discount += itemDiscount;
      prev.net += itemGross - itemDiscount;
      group.items.set(item.productId, prev);
    }
    groups.set(method, group);
  }

  const order = ["CASH", "QRIS"];
  return [...groups.entries()]
    .sort((a, b) => {
      const ai = order.indexOf(a[0]);
      const bi = order.indexOf(b[0]);
      return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi) || a[0].localeCompare(b[0]);
    })
    .map(([method, group]) => {
      const items = [...group.items.values()].sort((a, b) => b.gross - a.gross);
      return {
        method,
        txCount: group.txCount,
        items,
        subtotalGross: items.reduce((a, i) => a + i.gross, 0),
        subtotalDiscount: items.reduce((a, i) => a + i.discount, 0),
        subtotalNet: items.reduce((a, i) => a + i.net, 0),
      };
    });
}
