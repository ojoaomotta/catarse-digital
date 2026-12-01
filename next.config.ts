import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    formats: ["image/avif", "image/webp"],
    qualities: [75, 85],
    minimumCacheTTL: 2678400, // 31 days Edge cache
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    imageSizes: [256, 384, 512, 640],
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      // Adicionando permissão para o Bunny.net
      { protocol: "https", hostname: "vz-7cffe64a-76f.b-cdn.net" },
      // Adicionando permissão para o Supabase
      { protocol: "https", hostname: "ltvqklvtoufhracpwmor.supabase.co" },
      { protocol: "https", hostname: "**.r2.dev" },
    ],
  },
};

export default nextConfig;