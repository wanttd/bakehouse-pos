import { Croissant } from "lucide-react";
import { getStoreProfile } from "@/lib/settings";
import { Alert } from "@/components/ui/card";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const profile = await getStoreProfile();
  const params = await searchParams;
  const pendingRegistration = params.registered === "pending";

  return (
    <main className="flex min-h-dvh items-center justify-center bg-gradient-to-b from-brand-50 via-white to-brand-100/60 px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          {profile.logoDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={profile.logoDataUrl}
              alt={profile.brandName}
              className="mb-3 h-16 w-16 rounded-2xl border border-brand-100 bg-white object-contain p-1.5 shadow-lg shadow-brand-900/10"
            />
          ) : (
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-700 text-white shadow-lg shadow-brand-900/20">
              <Croissant className="h-8 w-8" />
            </div>
          )}
          <h1 className="text-xl font-bold tracking-tight text-brand-900">
            {profile.brandName}
          </h1>
          <p className="mt-1 text-sm text-stone-500">{profile.tagline || "Sistem Kasir POS"}</p>
        </div>
        <div className="rounded-2xl border border-brand-100 bg-white p-6 shadow-xl shadow-brand-900/5">
          <h2 className="mb-4 text-lg font-semibold text-stone-900">Masuk ke Akun</h2>
          {pendingRegistration ? (
            <Alert tone="success" className="mb-4">
              Pendaftaran berhasil. Akun Anda menunggu persetujuan Super Admin sebelum dapat
              digunakan.
            </Alert>
          ) : null}
          <LoginForm />
        </div>
        <p className="mt-6 text-center text-xs text-stone-400">
          POS &copy; {new Date().getFullYear()} {profile.brandName}
        </p>
      </div>
    </main>
  );
}
