"use server";
import { createPublicClient, serverSecret } from "@/lib/supabase/server";
import { quoteShipping, loadCartLines, ShippingError, checkDeliveryArea } from "@/lib/shipping";
import { cardRejectMessage, createCardPayment, createPixPayment, mpEnabled, type CardInput } from "@/lib/mercadopago";
import { notifySale } from "@/lib/notify";
import { after } from "next/server";
import { validCpf, validEmail } from "@/lib/validate";

export type CheckoutInput = {
  customer_name: string; customer_email: string; customer_phone: string; customer_cpf: string;
  cep: string; street: string; street_number: string; complement: string; district: string; city: string; state: string;
  payment_method: "pix" | "cartao"; shipping_id: string; coupon_code: string;
  items: { variant_id: string; quantity: number }[];
  card?: CardInput;
};
export type CheckoutResult = { redirect?: string; error?: string; challenge?: { url: string; creq: string } };

const digits = (s: string) => (s ?? "").replace(/\D/g, "");

export async function placeOrder(input: CheckoutInput): Promise<CheckoutResult> {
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
    const card = input.card;
    if (input.payment_method === "cartao" && mpEnabled() && (!card?.token || !card.payment_method_id || !(card.installments >= 1))) {
      return { error: "Preencha os dados do cartão." };
    }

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
    // Cartão digitado no site
    const { data: st } = await db.from("store_settings").select("max_installments").single();
    if (card!.installments > (st?.max_installments ?? 6)) {
      await db.rpc("discard_unpaid_order", { p_secret: serverSecret(), p_order_id: o.id });
      return { error: "Escolha um número de parcelas válido." };
    }
    let pay;
    try {
      pay = await createCardPayment(o, card!);
    } catch (e) {
      console.error("cartao", e);
      await db.rpc("discard_unpaid_order", { p_secret: serverSecret(), p_order_id: o.id });
      return { error: "Não foi possível processar o cartão. Confira os dados e tente de novo." };
    }
    if (pay.status === "approved") {
      await db.rpc("apply_payment_status", { p_secret: serverSecret(), p_order_id: o.id, p_mp_status: "approved", p_payment_id: String(pay.id) });
      // O aviso (celular e e-mail) sai depois da resposta: a cliente não espera por ele
      after(() => notifySale(o.id));
      return { redirect: orderUrl };
    }
    if (pay.status === "pending" || pay.status === "in_process") {
      await db.rpc("set_order_payment", { p_secret: serverSecret(), p_order_id: o.id, p_data: { mp_payment_id: String(pay.id), mp_status: pay.status } });
      const t = pay.three_ds_info;
      if (pay.status_detail === "pending_challenge" && t?.external_resource_url && t.creq) {
        return { redirect: orderUrl, challenge: { url: t.external_resource_url, creq: t.creq } };
      }
      return { redirect: orderUrl };
    }
    // Recusado na hora: descarta o pedido e a cliente tenta de novo, com outro cartão ou com Pix
    await db.rpc("discard_unpaid_order", { p_secret: serverSecret(), p_order_id: o.id });
    return { error: cardRejectMessage(pay.status_detail) };
  } catch (e) {
    if (e instanceof ShippingError) return { error: e.message };
    console.error("checkout", e);
    return { error: "Não foi possível concluir agora. Tente novamente em instantes." };
  }
}
