"use server";
import { createClient } from "@/lib/supabase/server";
import { checkDeliveryArea, ShippingError } from "@/lib/shipping";
import { distancePrice, geocodeCep, roadKm, type DistanceRule } from "@/lib/geo";

const digits = (s: string) => (s ?? "").replace(/\D/g, "");

async function adminClient() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("is_admin");
  if (!data) throw new Error("Acesso negado.");
  return supabase;
}

export type OriginInfo = { cep: string; label: string | null } | null;

/** Ponto de saída salvo (só o admin lê). */
export async function getOrigin(): Promise<OriginInfo> {
  const supabase = await adminClient();
  const { data } = await supabase.from("shipping_origin").select("cep, label").eq("id", 1).maybeSingle();
  return data ?? null;
}

/** Localiza o CEP de saída no mapa e salva. */
export async function saveOrigin(cepInput: string): Promise<{ ok: true; label: string; precision: string } | { ok: false; error: string }> {
  try {
    const supabase = await adminClient();
    const cep = digits(cepInput);
    if (cep.length !== 8) return { ok: false, error: "CEP inválido." };
    const g = await geocodeCep(cep);
    if (!g) return { ok: false, error: "Não conseguimos localizar esse CEP no mapa. Confira os números ou tente de novo em instantes." };
    const { error } = await supabase.from("shipping_origin")
      .upsert({ id: 1, cep, lat: g.lat, lng: g.lng, label: g.label, updated_at: new Date().toISOString() });
    if (error) return { ok: false, error: error.message };
    return { ok: true, label: g.label, precision: g.precision };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Simula o frete para um CEP com os valores digitados (antes de salvar). */
export async function testCep(cepInput: string, rule: DistanceRule):
  Promise<{ ok: true; km: number; price: number; label: string; precision: string } | { ok: false; error: string }> {
  try {
    const supabase = await adminClient();
    const cep = digits(cepInput);
    if (cep.length !== 8) return { ok: false, error: "CEP inválido." };
    const { data: o } = await supabase.from("shipping_origin").select("lat, lng").eq("id", 1).maybeSingle();
    if (!o) return { ok: false, error: "Salve primeiro o CEP de saída." };
    try { await checkDeliveryArea(cep); } catch (e) {
      if (e instanceof ShippingError) return { ok: false, error: e.message };
      throw e;
    }
    const g = await geocodeCep(cep);
    if (!g) return { ok: false, error: "Não conseguimos localizar esse CEP. Nesse caso a loja cobra o frete fixo." };
    const km = roadKm(o, g);
    return { ok: true, km, price: distancePrice(km, rule), label: g.label, precision: g.precision };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Botão "Enviar aviso de teste": manda para todos os aparelhos ativados e para o e-mail. */
export async function sendTestNotification(): Promise<{ push: { sent: number; failed: number }; email: { sent: boolean; error?: string } } | { error: string }> {
  try {
    await adminClient();
    const { notifyTest } = await import("@/lib/notify");
    return await notifyTest();
  } catch (e) {
    return { error: (e as Error).message };
  }
}
