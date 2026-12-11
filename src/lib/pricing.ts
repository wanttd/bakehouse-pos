export type DiscountLike = {
  id: string;
  name: string;
  type: string;
  value: number;
  minSpend: number;
  productId: string | null;
};

export type ManualDiscount = { type: "PERCENT" | "NOMINAL"; value: number };

export function computeDiscountTotal(
  subtotal: number,
  items: { productId: string; subtotal: number }[],
  discount: DiscountLike | null,
  manual: ManualDiscount | null
): number {
  const safeSubtotal = Number.isFinite(subtotal) ? Math.max(0, subtotal) : 0;
  if (safeSubtotal === 0) return 0;

  if (manual) {
    const value = Number.isFinite(manual.value) ? Math.max(0, manual.value) : 0;
    const raw =
      manual.type === "PERCENT"
        ? Math.floor((safeSubtotal * Math.min(100, value)) / 100)
        : value;
    return Math.max(0, Math.min(safeSubtotal, raw));
  }

  if (!discount) return 0;
  if (safeSubtotal < (discount.minSpend || 0)) return 0;

  const base = discount.productId
    ? items
        .filter((i) => i.productId === discount.productId)
        .reduce((acc, i) => acc + i.subtotal, 0)
    : safeSubtotal;

  const raw =
    discount.type === "PERCENT"
      ? Math.floor((base * Math.min(100, Math.max(0, discount.value))) / 100)
      : Math.max(0, discount.value);

  return Math.max(0, Math.min(safeSubtotal, Math.min(base, raw)));
}
