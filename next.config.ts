import type { NextConfig } from "next";
import { STATIC_SECURITY_HEADERS } from "./lib/security/headers";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  poweredByHeader: false,
  // Cabeçalhos de segurança fixos em toda resposta; a CSP, que muda a cada
  // requisição por causa do nonce, é aplicada no proxy (Fase 12).
  async headers() {
    return [{ source: "/:path*", headers: [...STATIC_SECURITY_HEADERS] }];
  },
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
