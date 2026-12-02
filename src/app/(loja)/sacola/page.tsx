import type { Metadata } from "next";
import { getSettings } from "@/lib/catalog";
import CartView from "@/components/loja/CartView";

export const metadata: Metadata = { title: "Sacola" };

export default async function SacolaPage() {
  const s = await getSettings();
  return (
    <div className="container-dua py-8 sm:py-12">
      <CartView pixDiscount={Number(s.pix_discount)} freeMin={Number(s.free_shipping_min)} installments={s.max_installments} />
    </div>
  );
}
