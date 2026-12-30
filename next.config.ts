import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const config: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // 1 Mo, comme les routes. Un dépôt de fichier passe par une route avec sa propre limite.
  experimental: { serverActions: { bodySizeLimit: "1mb" } },
  // Les fichiers de Next.js ne passent pas par `src/proxy.ts`.
  headers: async () => [{ source: "/_next/:chemin*", headers: [{ key: "X-Content-Type-Options", value: "nosniff" }, { key: "Cross-Origin-Resource-Policy", value: "same-origin" }] }],
};

export default createNextIntlPlugin("./src/i18n/request.ts")(config);
