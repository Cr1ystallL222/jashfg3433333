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
    return [
      {
        source: "/api/:path*",
        headers: [{ key: "Cache-Control", value: "public, s-maxage=180, stale-while-revalidate=600" }],
      },
    ];
  },
};

export default nextConfig;
