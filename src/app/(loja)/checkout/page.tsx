import type { Metadata } from "next";
import { getSettings } from "@/lib/catalog";
import CheckoutForm from "@/components/loja/CheckoutForm";
import { mpEnabled, mpPublicKey } from "@/lib/mercadopago";

export const metadata: Metadata = { title: "Finalizar compra", robots: { index: false } };

export default async function CheckoutPage() {
  const s = await getSettings();
  return (
    <div className="container-dua py-8 sm:py-12">
      <CheckoutForm pixDiscount={Number(s.pix_discount)} installments={s.max_installments} mpPublicKey={mpEnabled() ? mpPublicKey() : null} />
    </div>
  );
}
