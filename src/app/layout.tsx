import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Jost } from "next/font/google";
import "./globals.css";

const jost = Jost({ subsets: ["latin"], variable: "--font-jost" });
const cormorant = Cormorant_Garamond({
  subsets: ["latin"], weight: ["500", "600"], style: ["normal", "italic"], variable: "--font-cormorant",
});

export const metadata: Metadata = {
  title: { default: "DUA — Moda feminina", template: "%s · DUA" },
  description: "Peças atemporais, versáteis e cheias de estilo. Compre online com Pix ou cartão em até 6x. Entrega em Salvador e região metropolitana.",
  applicationName: "DUA",
  manifest: "/loja.webmanifest",
  appleWebApp: { capable: true, title: "DUA", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#5e1a33",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className={`${jost.variable} ${cormorant.variable}`}>{children}</body>
    </html>
  );
}
