"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Loader2, Save, Trash2 } from "lucide-react";
import { saveStoreProfileAction, type ProfileState } from "@/app/actions/profile";
import { Button } from "@/components/ui/button";
import { Alert, Card } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";
import { BranchSettings } from "./branch-settings";
import type { BranchData } from "./settings-client";

export type ProfileData = {
  brandName: string;
  tagline: string | null;
  address: string | null;
  phone: string | null;
  socialMedia: string | null;
  logoDataUrl: string | null;
};

async function compressImage(file: File, maxSize = 512): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = dataUrl;
  });

  const scale = Math.min(1, maxSize / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return dataUrl;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.85);
}

export function ProfileSettings({
  initial,
  branches,
}: {
  initial: ProfileData;
  branches: BranchData[];
}) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [logo, setLogo] = useState<string | null>(initial.logoDataUrl);
  const [removeLogo, setRemoveLogo] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [state, setState] = useState<ProfileState>({});
  const [pending, startTransition] = useTransition();

  async function onPickFile(file: File | null) {
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setState({ error: "Logo harus PNG, JPG, atau WEBP." });
      return;
    }
    setCompressing(true);
    setState({});
    try {
      const compressed = await compressImage(file);
      setLogo(compressed);
      setRemoveLogo(false);
    } catch {
      setState({ error: "Gagal memproses gambar logo." });
    } finally {
      setCompressing(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function submit(form: HTMLFormElement) {
    const fd = new FormData(form);
    fd.set("logoDataUrl", logo ?? "");
    fd.set("removeLogo", removeLogo ? "true" : "false");
    startTransition(async () => {
      const res = await saveStoreProfileAction({}, fd);
      setState(res);
      if (res.ok) router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <Card className="space-y-4 p-4">
        <div>
          <p className="text-sm font-semibold text-stone-900">Identitas & Logo Toko</p>
          <p className="text-xs text-stone-500">
            Otomatis diterapkan di halaman Login, header POS, struk `.jpeg`, dan laporan `.jpeg`.
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-dashed border-stone-300 bg-stone-50">
            {compressing ? (
              <Loader2 className="h-6 w-6 animate-spin text-stone-400" />
            ) : logo && !removeLogo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logo} alt="Logo toko" className="h-full w-full object-contain p-1" />
            ) : (
              <ImagePlus className="h-7 w-7 text-stone-300" />
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => onPickFile(e.target.files?.[0] ?? null)}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fileRef.current?.click()}
              disabled={compressing}
            >
              <ImagePlus className="h-4 w-4 shrink-0" />
              {logo && !removeLogo ? "Ganti Logo" : "Unggah Logo"}
            </Button>
            {logo && !removeLogo ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="border-rose-200 text-rose-700"
                onClick={() => {
                  setRemoveLogo(true);
                  setLogo(null);
                }}
              >
                <Trash2 className="h-4 w-4 shrink-0" />
                Hapus Logo
              </Button>
            ) : null}
            <p className="w-full text-[11px] text-stone-400">
              PNG/JPG/WEBP &middot; otomatis dikompresi ke maksimal 512px.
            </p>
          </div>
        </div>

        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            submit(e.currentTarget);
          }}
        >
          <div className="grid gap-2 sm:grid-cols-2">
            <div>
              <Label htmlFor="brand-name">Nama Brand Toko</Label>
              <Input id="brand-name" name="brandName" defaultValue={initial.brandName} required />
            </div>
            <div>
              <Label htmlFor="brand-tagline">Tagline</Label>
              <Input id="brand-tagline" name="tagline" defaultValue={initial.tagline ?? ""} />
            </div>
            <div>
              <Label htmlFor="brand-phone">No. Telepon / WA Toko</Label>
              <Input id="brand-phone" name="phone" defaultValue={initial.phone ?? ""} />
            </div>
            <div>
              <Label htmlFor="brand-social">Sosial Media</Label>
              <Input
                id="brand-social"
                name="socialMedia"
                defaultValue={initial.socialMedia ?? ""}
                placeholder="IG: @malangstrudel"
              />
            </div>
          </div>
          <div>
            <Label htmlFor="brand-address">Alamat Pusat</Label>
            <Textarea
              id="brand-address"
              name="address"
              defaultValue={initial.address ?? ""}
              rows={2}
            />
          </div>

          {state.error ? <Alert tone="error">{state.error}</Alert> : null}
          {state.ok ? <Alert tone="success">{state.message}</Alert> : null}

          <Button type="submit" disabled={pending || compressing}>
            <Save className="h-4 w-4 shrink-0" />
            {pending ? "Menyimpan..." : "Simpan Profil Toko"}
          </Button>
        </form>
      </Card>

      <div>
        <p className="mb-2 text-sm font-semibold text-stone-900">Lokasi / Cabang</p>
        <BranchSettings branches={branches} />
      </div>
    </div>
  );
}
