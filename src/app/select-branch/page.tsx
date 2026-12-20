import { redirect } from "next/navigation";
import { Store } from "lucide-react";
import { getActiveShift, requireUser } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { getStoreProfile } from "@/lib/settings";
import { SignOutButton } from "@/components/layout/sign-out-button";
import { OpenShiftClient } from "./open-shift-client";
import { LastShiftReport } from "./last-shift-report";

export default async function SelectBranchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  if (user.role === "SUPER_ADMIN") redirect("/dashboard");

  const activeShift = await getActiveShift(user.id);
  if (activeShift) redirect("/pos");

  const params = await searchParams;
  const reportParam = typeof params.report === "string" ? params.report : "";

  const [branches, profile, latestClosed, reportedShift] = await Promise.all([
    prisma.branch.findMany({
      where: { isActive: true, isSelectable: true },
      orderBy: { name: "asc" },
      include: {
        shifts: {
          where: { status: "ACTIVE" },
          include: { cashier: true },
          take: 1,
        },
      },
    }),
    getStoreProfile(),
    prisma.shift.findFirst({
      where: { cashierId: user.id, status: "CLOSED" },
      orderBy: { closedAt: "desc" },
      select: { id: true },
    }),
    reportParam
      ? prisma.shift.findFirst({
          where: { id: reportParam, cashierId: user.id },
          select: { id: true },
        })
      : Promise.resolve(null),
  ]);

  const branchList = branches.map((b) => ({
    id: b.id,
    name: b.name,
    address: b.address,
    phone: b.phone,
    busyBy: b.shifts[0]?.cashier.name ?? null,
  }));

  return (
    <main className="min-h-dvh bg-stone-50">
      <header className="safe-top sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-stone-200 bg-white/95 px-3 backdrop-blur">
        <div className="flex min-w-0 items-center gap-2">
          {profile.logoDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={profile.logoDataUrl}
              alt={profile.brandName}
              className="h-9 w-9 shrink-0 rounded-lg border border-stone-200 bg-white object-contain p-0.5"
            />
          ) : (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-white">
              <Store className="h-4 w-4" />
            </div>
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold leading-tight text-stone-900">
              Pilih Cabang
            </p>
            <p className="truncate text-[11px] leading-tight text-stone-500">{user.name}</p>
          </div>
        </div>
        <SignOutButton userName={user.name} />
      </header>

      <div className="mx-auto w-full max-w-2xl px-4 py-6">
        <h1 className="text-xl font-bold text-stone-900">Buka Shift</h1>
        <p className="mt-1 text-sm text-stone-500">
          Pilih cabang tempat Anda bertugas. Stok seluruh produk dimulai dari 0, isi lewat
          Transfer Stok Masuk setelah shift dibuka.
        </p>

        <div className="mt-3">
          <LastShiftReport
            latestShiftId={latestClosed?.id ?? null}
            autoOpenShiftId={reportedShift?.id ?? null}
            brand={{ name: profile.brandName, logoUrl: profile.logoDataUrl }}
          />
        </div>

        <OpenShiftClient branches={branchList} />
      </div>
    </main>
  );
}
