import "server-only";
import crypto from "node:crypto";

const API = "https://api.mercadopago.com";
export const mpEnabled = () => Boolean(process.env.MP_ACCESS_TOKEN);
const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
const notificationUrl = () => (siteUrl().startsWith("https://") ? `${siteUrl()}/api/webhooks/mercadopago` : undefined);

async function mp<T>(path: string, init: RequestInit & { idempotency?: string } = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${process.env.MP_ACCESS_TOKEN}`,
      "Content-Type": "application/json",
      ...(init.idempotency ? { "X-Idempotency-Key": init.idempotency } : {}),
    },
    cache: "no-store",
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`Mercado Pago: ${data?.message ?? res.status}`);
  return data as T;
}

type OrderInfo = { id: string; number: number; access_token: string; total: number; email: string; name: string; cpf: string };

export async function createPixPayment(o: OrderInfo) {
  const [first, ...rest] = o.name.trim().split(/\s+/);
  const expires = new Date(Date.now() + 30 * 60 * 1000);
  const p = await mp<{ id: number; status: string; point_of_interaction: { transaction_data: { qr_code: string; qr_code_base64: string } } }>("/v1/payments", {
    method: "POST",
    idempotency: `pix-${o.id}`,
    body: JSON.stringify({
      transaction_amount: Number(o.total),
      description: `Pedido DUA #${o.number}`,
      payment_method_id: "pix",
      external_reference: o.id,
      notification_url: notificationUrl(),
      date_of_expiration: expires.toISOString().replace("Z", "+00:00"),
      payer: { email: o.email, first_name: first, last_name: rest.join(" ") || first, identification: { type: "CPF", number: o.cpf } },
    }),
  });
  return {
    mp_payment_id: String(p.id), mp_status: p.status, pix_expires_at: expires.toISOString(),
    pix_qr: p.point_of_interaction.transaction_data.qr_code, pix_qr_base64: p.point_of_interaction.transaction_data.qr_code_base64,
  };
}

export async function createPreference(o: OrderInfo, method: "cartao" | "boleto", maxInstallments: number) {
  const back = `${siteUrl()}/pedido/${o.id}?t=${o.access_token}&novo=1`;
  const pref = await mp<{ id: string; init_point: string }>("/checkout/preferences", {
    method: "POST",
    idempotency: `pref-${o.id}`,
    body: JSON.stringify({
      items: [{ id: o.id, title: `Pedido DUA #${o.number}`, quantity: 1, unit_price: Number(o.total), currency_id: "BRL" }],
      payer: { email: o.email, name: o.name },
      external_reference: o.id,
      notification_url: notificationUrl(),
      back_urls: { success: back, pending: back, failure: back },
      auto_return: siteUrl().startsWith("https://") ? "approved" : undefined,
      statement_descriptor: "DUA",
      payment_methods: method === "cartao"
        ? { installments: maxInstallments, excluded_payment_types: [{ id: "ticket" }, { id: "bank_transfer" }, { id: "atm" }] }
        : { excluded_payment_types: [{ id: "credit_card" }, { id: "debit_card" }, { id: "bank_transfer" }, { id: "prepaid_card" }] },
    }),
  });
  return pref;
}

export const getPayment = (id: string) =>
  mp<{ id: number; status: string; external_reference: string | null; transaction_amount: number }>(`/v1/payments/${encodeURIComponent(id)}`);

/** Confere a assinatura do webhook (x-signature) com a chave secreta do Mercado Pago. */
export function validWebhookSignature(headers: Headers, dataId: string) {
  const secret = process.env.MP_WEBHOOK_SECRET;
  if (!secret) return true; // sem chave configurada: o status é sempre conferido direto na API do Mercado Pago
  const sig = headers.get("x-signature") ?? "";
  const requestId = headers.get("x-request-id") ?? "";
  const parts = Object.fromEntries(sig.split(",").map((p) => p.trim().split("=") as [string, string]));
  if (!parts.ts || !parts.v1) return false;
  const manifest = `id:${dataId.toLowerCase()};request-id:${requestId};ts:${parts.ts};`;
  const hmac = crypto.createHmac("sha256", secret).update(manifest).digest("hex");
  return hmac.length === parts.v1.length && crypto.timingSafeEqual(Buffer.from(hmac), Buffer.from(parts.v1));
}
