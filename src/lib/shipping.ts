import "server-only";
import { createPublicClient, serverSecret } from "@/lib/supabase/server";
import { distancePrice, geocodeCep, roadKm } from "@/lib/geo";

export type Quote = { id: string; name: string; price: number; days: string; km?: number };

/** Área de entrega: Salvador e os municípios da Região Metropolitana de Salvador (BA). */
export const DELIVERY_AREA_TEXT = "Salvador e região metropolitana";
const DELIVERY_CITIES = [
  "salvador", "camacari", "candeias", "dias d'avila", "itaparica", "lauro de freitas", "madre de deus",
  "mata de sao joao", "pojuca", "sao francisco do conde", "sao sebastiao do passe", "simoes filho", "vera cruz",
];
const DEFAULT_DAYS = "1 a 3 dias úteis";

/** Erro com mensagem que pode ser mostrada para a cliente. */
export class ShippingError extends Error {}

const norm = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’`´]/g, "'").toLowerCase().trim();

/** Confere pelo CEP (ViaCEP) se o endereço fica na área de entrega. */
export async function checkDeliveryArea(cep: string) {
  let data: { erro?: boolean | string; localidade?: string; uf?: string } | null = null;
  try {
    const res = await fetch(`https://viacep.com.br/ws/${cep}/json/`, { cache: "no-store", signal: AbortSignal.timeout(6000) });
    if (res.ok) data = await res.json();
  } catch {
    data = null;
  }
  if (!data) {
    // ViaCEP fora do ar: aceita só a faixa de CEP de Salvador (40000-000 a 42599-999)
    const n = Number(cep);
    if (n >= 40000000 && n <= 42599999) return { city: "Salvador", uf: "BA" };
    throw new ShippingError("Não conseguimos confirmar o CEP agora. Tente novamente em instantes.");
  }
  if (data.erro) throw new ShippingError("CEP não encontrado. Confira os números.");
  const ok = data.uf === "BA" && DELIVERY_CITIES.includes(norm(data.localidade ?? ""));
  if (!ok) throw new ShippingError(`Por enquanto entregamos apenas em ${DELIVERY_AREA_TEXT}.`);
  return { city: data.localidade!, uf: data.uf! };
}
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
  if (!/^\d{8}$/.test(cep)) throw new ShippingError("CEP inválido");
  await checkDeliveryArea(cep);
  const lines = await loadCartLines(items);
  const { data: s } = await createPublicClient().from("store_settings").select("free_shipping_min, flat_shipping, delivery_days, ship_distance, ship_base, ship_per_km, ship_min, ship_max").single();
  // Prazo definido pela loja em Configurações
  const days = s?.delivery_days?.trim() || DEFAULT_DAYS;
  const subtotal = lines.reduce((t, l) => t + l.unit * l.qty, 0);

  if (lines.length && subtotal - discount >= Number(s!.free_shipping_min)) {
    return [{ id: "gratis", name: "Frete grátis", price: 0, days }];
  }

  // Frete por distância a partir do ponto de saída (Configurações)
  if (s?.ship_distance && lines.length) {
    const q = await distanceQuote(cep, days, {
      base: Number(s.ship_base), perKm: Number(s.ship_per_km), min: Number(s.ship_min), max: s.ship_max == null ? null : Number(s.ship_max),
    });
    if (q) return [q];
    // se não conseguir localizar o CEP, cai no frete fixo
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
  return [{ id: "padrao", name: `Entrega em ${DELIVERY_AREA_TEXT}`, price: Number(s!.flat_shipping), days }];
}

async function distanceQuote(cep: string, days: string, rule: Parameters<typeof distancePrice>[1]): Promise<Quote | null> {
  const { data } = await createPublicClient().rpc("get_shipping_origin", { p_secret: serverSecret() });
  const origin = (data as { lat: number; lng: number }[] | null)?.[0];
  if (!origin) return null;
  const dest = await geocodeCep(cep);
  if (!dest) return null;
  const km = roadKm(origin, dest);
  const shown = Math.max(1, Math.round(km));
  return { id: "distancia", name: `Entrega por motoboy (${shown} km)`, price: distancePrice(km, rule), days, km: shown };
}
