import type { NextConfig } from "next";

/**
 * Конфиг Next.js.
 *
 * - App Router (`src/app`) — страницы = папки с `page.tsx`.
 * - `images.remotePatterns` — разрешаем внешние превью NFT (заглушки).
 *   Когда появится свой CDN — просто добавьте его домен сюда.
 */
const nextConfig: NextConfig = {
  reactStrictMode: true,
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "picsum.photos" },
      // OpenSea-CDN: image_url/banner лежат на *.seadn.io (i.seadn.io, i2c.seadn.io...)
      { protocol: "https", hostname: "*.seadn.io" },
      { protocol: "https", hostname: "icons.llamao.fi" },
    ],
  },
  async headers() {
    // P0-1: приватные API никогда не кешируются общим кешем.
    // Публичный кеш — только явно для безопасных GET витрины.
    const noStore = [{ key: "Cache-Control", value: "private, no-store, must-revalidate" }];
    const publicShowcase = [
      { key: "Cache-Control", value: "public, s-maxage=180, stale-while-revalidate=600" },
    ];
    return [
      { source: "/api/collections/:path*", headers: publicShowcase },
      { source: "/api/tokens/:path*", headers: publicShowcase },
      { source: "/api/chains/:path*", headers: publicShowcase },
      { source: "/api/auth/:path*", headers: noStore },
      { source: "/api/profile/:path*", headers: noStore },
      { source: "/api/admin/:path*", headers: noStore },
      { source: "/api/support/:path*", headers: noStore },
      { source: "/api/notifications/:path*", headers: noStore },
      { source: "/api/search/:path*", headers: noStore },
    ];
  },
};

export default nextConfig;
