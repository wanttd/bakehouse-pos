import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MS POS - Malang Strudel Bakehouse",
    short_name: "MS POS",
    description:
      "Aplikasi kasir POS Malang Strudel Bakehouse: shift, stok, penjualan, laporan, dan struk digital.",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f8fafc",
    theme_color: "#2d6a4f",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
