import { CartProvider } from "@/components/loja/CartProvider";
import Header from "@/components/loja/Header";
import Footer from "@/components/loja/Footer";
import { WhatsIcon } from "@/components/loja/Icons";
import { getCategories, getSettings } from "@/lib/catalog";

// Sempre busca os dados na hora: produto novo aparece na loja na mesma hora
export const dynamic = "force-dynamic";

export default async function LojaLayout({ children }: { children: React.ReactNode }) {
  const [categories, s] = await Promise.all([getCategories(), getSettings()]);
  return (
    <CartProvider>
      <Header categories={categories} announcement={s.announcement} />
      <main>{children}</main>
      <Footer categories={categories} s={s} />
      {s.whatsapp && (
        <a href={`https://wa.me/55${s.whatsapp.replace(/\D/g, "")}`} target="_blank" aria-label="Falar no WhatsApp"
          className="fixed bottom-5 right-5 z-40 w-14 h-14 rounded-full bg-[#1f8f4e] text-white grid place-items-center shadow-lg hover:scale-105 transition-transform">
          <WhatsIcon />
        </a>
      )}
    </CartProvider>
  );
}
