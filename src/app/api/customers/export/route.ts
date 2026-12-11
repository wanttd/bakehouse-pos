import { getSessionUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { ROLE } from "@/lib/constants";

function csvCell(value: unknown): string {
  const text = String(value ?? "").replace(/"/g, '""');
  return `"${text}"`;
}

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user || user.role !== ROLE.SUPER_ADMIN) {
    return new Response("Forbidden", { status: 403 });
  }

  const url = new URL(request.url);
  const q = (url.searchParams.get("q") ?? "").replace(/\D/g, "");
  const branchId = url.searchParams.get("branchId") ?? "";

  const customers = await prisma.customer.findMany({
    where: {
      ...(q ? { whatsapp: { contains: q } } : {}),
      ...(branchId ? { lastBranchId: branchId } : {}),
    },
    include: { lastBranch: true },
    orderBy: { totalSpend: "desc" },
  });

  const header = [
    "No WhatsApp",
    "Total Transaksi",
    "Total Belanja (Rp)",
    "Cabang Terakhir",
    "Produk Terakhir",
    "Terakhir Kirim Struk",
  ];

  const rows = customers.map((c) => [
    c.whatsapp,
    c.totalTransactions,
    c.totalSpend,
    c.lastBranch?.name ?? "",
    c.lastProductName ?? "",
    c.lastReceiptSentAt?.toISOString() ?? "",
  ]);

  const csv = "\uFEFF" + [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="database-customer-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
