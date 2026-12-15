import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    serverActions: {
      // Decisão T3: extrato de até 4 MB enviado direto por Server Action. O
      // corpo ganha uma folga para o envio multipart e fica abaixo dos 4,5 MB
      // aceitos pelas funções da Vercel.
      bodySizeLimit: "4.4mb",
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
