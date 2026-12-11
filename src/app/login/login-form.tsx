"use client";

import { useActionState } from "react";
import Link from "next/link";
import { LockKeyhole, LogIn, UserRound } from "lucide-react";
import { loginAction, type AuthState } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Alert } from "@/components/ui/card";

const initial: AuthState = {};

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, initial);

  return (
    <form action={action} className="space-y-4">
      {state.error ? <Alert tone="error">{state.error}</Alert> : null}
      <div>
        <Label htmlFor="username">Username</Label>
        <div className="relative">
          <UserRound className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 shrink-0 -translate-y-1/2 text-stone-400" />
          <Input
            id="username"
            name="username"
            autoComplete="username"
            placeholder="Masukkan username"
            className="pl-11"
            required
          />
        </div>
      </div>
      <div>
        <Label htmlFor="password">Password</Label>
        <div className="relative">
          <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 shrink-0 -translate-y-1/2 text-stone-400" />
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            placeholder="Masukkan password"
            className="pl-11"
            required
          />
        </div>
      </div>
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        <LogIn className="h-5 w-5 shrink-0" />
        {pending ? "Memproses..." : "Masuk"}
      </Button>
      <p className="text-center text-sm text-stone-500">
        Belum punya akun?{" "}
        <Link href="/register" className="font-medium text-brand-600 hover:underline">
          Daftar sebagai Kasir
        </Link>
      </p>
    </form>
  );
}
