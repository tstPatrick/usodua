"use server";
import { createPublicClient, serverSecret } from "@/lib/supabase/server";
import { quoteShipping, loadCartLines, ShippingError, checkDeliveryArea } from "@/lib/shipping";
import { createPixPayment, createPreference, mpEnabled } from "@/lib/mercadopago";
import { validCpf, validEmail } from "@/lib/validate";

export type CheckoutInput = {
  customer_name: string; customer_email: string; customer_phone: string; customer_cpf: string;
  cep: string; street: string; street_number: string; complement: string; district: string; city: string; state: string;
  payment_method: "pix" | "cartao"; shipping_id: string; coupon_code: string;
  items: { variant_id: string; quantity: number }[];
};

const digits = (s: string) => (s ?? "").replace(/\D/g, "");

export async function placeOrder(input: CheckoutInput): Promise<{ redirect?: string; error?: string }> {
  try {
    const name = input.customer_name?.trim() ?? "";
    if (name.split(/\s+/).length < 2) return { error: "Informe seu nome completo." };
    if (!validEmail(input.customer_email)) return { error: "E-mail inválido." };
    if (digits(input.customer_phone).length < 10) return { error: "Telefone inválido (com DDD)." };
    if (!validCpf(input.customer_cpf)) return { error: "CPF inválido." };
    const cep = digits(input.cep);
    if (cep.length !== 8) return { error: "CEP inválido." };
    for (const k of ["street", "street_number", "district", "city", "state"] as const) {
      if (!input[k]?.trim()) return { error: "Preencha o endereço completo." };
    }
    if (!["pix", "cartao"].includes(input.payment_method)) return { error: "Escolha a forma de pagamento." };
    const items = (input.items ?? []).slice(0, 50).map((i) => ({ variant_id: String(i.variant_id), quantity: Math.max(1, Math.min(20, Math.floor(Number(i.quantity)) || 1)) }));
    if (!items.length) return { error: "Sua sacola está vazia." };

    const db = createPublicClient();
    const lines = await loadCartLines(items);
    const subtotal = lines.reduce((t, l) => t + l.unit * l.qty, 0);
    let discount = 0;
    if (input.coupon_code?.trim()) {
      const { data } = await db.rpc("coupon_discount", { p_code: input.coupon_code, p_subtotal: subtotal });
      if (data === null) return { error: "Cupom inválido ou expirado." };
      discount = Number(data);
    }
    // Cidade e UF vêm do CEP (não do que foi digitado), para valer a área de entrega
    const area = await checkDeliveryArea(cep);
    const quotes = await quoteShipping(cep, items, discount);
    const quote = quotes.find((q) => q.id === input.shipping_id) ?? (quotes.length === 1 ? quotes[0] : undefined);
    if (!quote) return { error: "Escolha a forma de entrega novamente." };

    const { data: order, error } = await db.rpc("create_order", {
      p_secret: serverSecret(),
      p_order: {
        customer_name: name, customer_email: input.customer_email.trim(), customer_phone: input.customer_phone.trim(),
        customer_cpf: digits(input.customer_cpf), cep, street: input.street.trim(), street_number: input.street_number.trim(),
        complement: input.complement?.trim() ?? "", district: input.district.trim(), city: area.city, state: area.uf,
        payment_method: input.payment_method, shipping: quote.price, shipping_service: quote.name,
        coupon_code: input.coupon_code?.trim() || null, items,
      },
    });
    if (error) {
      const m = error.message;
      if (m.includes("estoque")) return { error: `Ops! ${m.replace("estoque insuficiente para", "Não temos estoque suficiente de")}. Ajuste a sacola.` };
      if (m.includes("indisponivel")) return { error: "Um dos produtos não está mais disponível. Revise a sacola." };
      return { error: "Não foi possível criar o pedido. Tente novamente." };
    }

    const o = { id: order.id, number: order.number, access_token: order.access_token, total: Number(order.total), email: order.customer_email, name, cpf: digits(input.customer_cpf) };
    const orderUrl = `/pedido/${o.id}?t=${o.access_token}&novo=1`;
    if (!mpEnabled()) return { redirect: orderUrl };

    if (input.payment_method === "pix") {
      const pix = await createPixPayment(o);
      await db.rpc("set_order_payment", { p_secret: serverSecret(), p_order_id: o.id, p_data: pix });
      return { redirect: orderUrl };
    }
    const { data: s } = await db.from("store_settings").select("max_installments").single();
    const pref = await createPreference(o, s?.max_installments ?? 6);
    await db.rpc("set_order_payment", { p_secret: serverSecret(), p_order_id: o.id, p_data: { mp_preference_id: pref.id } });
    return { redirect: pref.init_point };
  } catch (e) {
    if (e instanceof ShippingError) return { error: e.message };
    console.error("checkout", e);
    return { error: "Não foi possível concluir agora. Tente novamente em instantes." };
  }
}
