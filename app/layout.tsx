import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "Finanças do Noia", template: "%s · Finanças do Noia" },
  description: "Seu dinheiro sob controle.",
};

export const viewport: Viewport = {
  themeColor: "#101311",
  colorScheme: "dark",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      className={`dark ${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <Suspense fallback={null}>
          <RenderPerRequest>{children}</RenderPerRequest>
        </Suspense>
      </body>
    </html>
  );
}

/**
 * CSP com nonce (Fase 12): o nonce muda a cada requisição, então nada da
 * página pode ser pré-renderizado no build, ou os scripts dessa parte sairiam
 * sem nonce e seriam bloqueados. Só o <html> e o <body> ficam estáticos.
 */
async function RenderPerRequest({ children }: { children: ReactNode }) {
  await connection();
  return children;
}
