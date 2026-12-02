import "server-only";
import { createPublicClient } from "@/lib/supabase/server";

export type Quote = { id: string; name: string; price: number; days: string };
type Item = { variant_id: string; quantity: number };

/** Lê preços e medidas direto do banco (nunca confia no navegador). */
export async function loadCartLines(items: Item[]) {
  const ids = items.map((i) => i.variant_id).filter((x) => /^[0-9a-f-]{36}$/i.test(x));
  if (!ids.length) return [];
  const { data } = await createPublicClient()
    .from("product_variants")
    .select("id, stock, products(id, price, promo_price, weight_g, length_cm, width_cm, height_cm, active)")
    .in("id", ids);
  return (data ?? []).map((v) => {
    const p = v.products as unknown as { id: string; price: number; promo_price: number | null; weight_g: number | null; length_cm: number | null; width_cm: number | null; height_cm: number | null; active: boolean };
    const qty = items.find((i) => i.variant_id === v.id)?.quantity ?? 1;
    return { variant_id: v.id, qty, stock: v.stock, unit: Number(p.promo_price ?? p.price), p };
  });
}

export async function quoteShipping(cep: string, items: Item[], discount = 0): Promise<Quote[]> {
  if (!/^\d{8}$/.test(cep)) throw new Error("CEP inválido");
  const lines = await loadCartLines(items);
  const { data: s } = await createPublicClient().from("store_settings").select("free_shipping_min, flat_shipping").single();
  const subtotal = lines.reduce((t, l) => t + l.unit * l.qty, 0);

  if (lines.length && subtotal - discount >= Number(s!.free_shipping_min)) {
    return [{ id: "gratis", name: "Frete grátis", price: 0, days: "5 a 12 dias úteis" }];
  }

  const token = process.env.MELHOR_ENVIO_TOKEN;
  const from = process.env.MELHOR_ENVIO_FROM_CEP;
  if (token && from && lines.length) {
    try {
      const res = await fetch("https://melhorenvio.com.br/api/v2/me/shipment/calculate", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "application/json", "User-Agent": "Loja DUA" },
        body: JSON.stringify({
          from: { postal_code: from }, to: { postal_code: cep },
          products: lines.map((l) => ({
            id: l.variant_id, width: Number(l.p.width_cm ?? 15), height: Number(l.p.height_cm ?? 3), length: Number(l.p.length_cm ?? 20),
            weight: Number(l.p.weight_g ?? 200) / 1000, insurance_value: l.unit, quantity: l.qty,
          })),
        }),
        cache: "no-store",
      });
      const data = (await res.json()) as { id: number; name: string; price?: string; custom_price?: string; delivery_time?: number; custom_delivery_time?: number; error?: string; company?: { name: string } }[];
      const quotes = (Array.isArray(data) ? data : []).filter((q) => !q.error && (q.custom_price ?? q.price)).map((q) => ({
        id: `me-${q.id}`, name: `${q.company?.name ?? ""} ${q.name}`.trim(),
        price: Number(q.custom_price ?? q.price), days: `${q.custom_delivery_time ?? q.delivery_time} dias úteis`,
      })).sort((a, b) => a.price - b.price).slice(0, 4);
      if (quotes.length) return quotes;
    } catch {
      // se o Melhor Envio falhar, cai no frete fixo
    }
  }
  return [{ id: "padrao", name: "Entrega padrão", price: Number(s!.flat_shipping), days: "5 a 12 dias úteis" }];
}
