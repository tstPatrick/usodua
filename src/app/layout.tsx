import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Jost } from "next/font/google";
import "./globals.css";

const jost = Jost({ subsets: ["latin"], variable: "--font-jost" });
const cormorant = Cormorant_Garamond({
  // Só o estilo normal: o itálico não é usado em nenhuma página e era baixado em todas
  subsets: ["latin"], weight: ["500", "600"], style: ["normal"], variable: "--font-cormorant",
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

const SPLASH_JS = `try{var d=document.documentElement,s=matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;if(s&&!sessionStorage.getItem("dua-splash")){sessionStorage.setItem("dua-splash","1");d.classList.add("splash");setTimeout(function(){d.classList.remove("splash")},matchMedia("(prefers-reduced-motion: reduce)").matches?900:2300)}}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <body className={`${jost.variable} ${cormorant.variable}`}>
        {/* Abertura do app (B): só quando aberto pelo ícone, uma vez por abertura */}
        <script dangerouslySetInnerHTML={{ __html: SPLASH_JS }} />
        <div className="dua-splash" aria-hidden="true"><i /></div>
        {children}
      </body>
    </html>
  );
}
