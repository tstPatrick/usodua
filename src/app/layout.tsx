import type { Metadata } from "next";
import { Cormorant_Garamond, Jost } from "next/font/google";
import "./globals.css";

const jost = Jost({ subsets: ["latin"], variable: "--font-jost" });
const cormorant = Cormorant_Garamond({
  subsets: ["latin"], weight: ["500", "600"], style: ["normal", "italic"], variable: "--font-cormorant",
});

export const metadata: Metadata = {
  title: { default: "DUA — Moda feminina", template: "%s · DUA" },
  description: "Peças atemporais, versáteis e cheias de estilo. Compre online com Pix ou cartão em até 6x. Entrega em Salvador e região metropolitana.",
  icons: { icon: "/img/logo-mark.png" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className={`${jost.variable} ${cormorant.variable}`}>{children}</body>
    </html>
  );
}
