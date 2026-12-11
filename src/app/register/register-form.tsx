"use client";

import { useActionState } from "react";
import Link from "next/link";
import { UserPlus } from "lucide-react";
import { registerAction, type AuthState } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Alert } from "@/components/ui/card";

const initial: AuthState = {};

export function RegisterForm() {
  const [state, action, pending] = useActionState(registerAction, initial);

  return (
    <form action={action} className="space-y-4">
      {state.error ? <Alert tone="error">{state.error}</Alert> : null}
      <div>
        <Label htmlFor="name">Nama Lengkap</Label>
        <Input id="name" name="name" placeholder="Contoh: Siti Aminah" required />
      </div>
      <div>
        <Label htmlFor="username">Username</Label>
        <Input id="username" name="username" autoComplete="username" placeholder="Minimal 3 karakter" required />
      </div>
      <div>
        <Label htmlFor="password">Password</Label>
        <Input id="password" name="password" type="password" autoComplete="new-password" placeholder="Minimal 4 karakter" required />
      </div>
      <div>
        <Label htmlFor="confirm">Konfirmasi Password</Label>
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" placeholder="Ulangi password" required />
      </div>
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        <UserPlus className="h-5 w-5 shrink-0" />
        {pending ? "Mendaftar..." : "Daftar Akun Kasir"}
      </Button>
      <p className="text-center text-sm text-stone-500">
        Sudah punya akun?{" "}
        <Link href="/login" className="font-medium text-brand-600 hover:underline">
          Masuk
        </Link>
      </p>
    </form>
  );
}
