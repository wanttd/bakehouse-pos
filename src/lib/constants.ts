export const ROLE = {
  SUPER_ADMIN: "SUPER_ADMIN",
  CASHIER: "CASHIER",
} as const;

export type Role = (typeof ROLE)[keyof typeof ROLE];

export const SHIFT_STATUS = {
  ACTIVE: "ACTIVE",
  CLOSED: "CLOSED",
} as const;

export const PAYMENT_METHOD = {
  CASH: "CASH",
  QRIS: "QRIS",
} as const;

export const TX_STATUS = {
  COMPLETED: "COMPLETED",
  EDIT_PENDING: "EDIT_PENDING",
  VOID_PENDING: "VOID_PENDING",
  EDITED: "EDITED",
  VOIDED: "VOIDED",
} as const;

export const USAGE_CATEGORY = {
  TESTER: "TESTER",
  SPOILAGE: "SPOILAGE",
  OPERATIONAL: "OPERATIONAL",
} as const;

export type UsageCategory = (typeof USAGE_CATEGORY)[keyof typeof USAGE_CATEGORY];

export const USAGE_LABEL: Record<string, string> = {
  TESTER: "Tester / Sample",
  SPOILAGE: "Barang Rusak / Expired",
  OPERATIONAL: "Operasional Toko",
};

export const TX_STATUS_LABEL: Record<string, string> = {
  COMPLETED: "Selesai (Valid)",
  EDIT_PENDING: "Menunggu Persetujuan Edit",
  VOID_PENDING: "Menunggu Persetujuan Batal",
  EDITED: "Diubah (Disetujui Teddy)",
  VOIDED: "Dibatalkan / Void",
};

export const TX_STATUS_STYLE: Record<string, string> = {
  COMPLETED: "bg-emerald-100 text-emerald-800 border-emerald-200",
  EDIT_PENDING: "bg-amber-100 text-amber-800 border-amber-200",
  VOID_PENDING: "bg-rose-100 text-rose-800 border-rose-200",
  EDITED: "bg-sky-100 text-sky-800 border-sky-200",
  VOIDED: "bg-zinc-200 text-zinc-600 border-zinc-300",
};

export const TELEGRAM_KEYS = {
  BOT_TOKEN: "telegram_bot_token",
  CHAT_ID: "telegram_chat_id",
} as const;

export const PROTECTED_USERNAME = "Teddy";

export const DIVIDER_STYLE: Record<string, string> = {
  DASH: "----------------------------------------",
  DOUBLE: "========================================",
  STAR: "****************************************",
};

export const PAPER_WIDTHS = [58, 80] as const;
