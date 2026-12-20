import "server-only";
import crypto from "node:crypto";

const API = "https://api.mercadopago.com";
export const mpEnabled = () => Boolean(process.env.MP_ACCESS_TOKEN);
/** Chave pública (pode aparecer no site): usada pelos campos seguros do cartão. */
export const mpPublicKey = () => process.env.MP_PUBLIC_KEY || "APP_USR-a1c16837-2618-42de-9899-287a22916fe0";
const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
const notificationUrl = () => (siteUrl().startsWith("https://") ? `${siteUrl()}/api/webhooks/mercadopago` : undefined);

/** `timeout`: tempo máximo de espera em ms; `false` para esperar a resposta (cobrança no cartão). */
async function mp<T>(path: string, { idempotency, timeout = 20_000, ...init }: RequestInit & { idempotency?: string; timeout?: number | false } = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${process.env.MP_ACCESS_TOKEN}`,
      "Content-Type": "application/json",
      ...(idempotency ? { "X-Idempotency-Key": idempotency } : {}),
    },
    cache: "no-store",
    // Sem resposta no prazo: desiste, em vez de deixar a cliente esperando para sempre
    signal: timeout ? AbortSignal.timeout(timeout) : undefined,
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

export type CardInput = { token: string; installments: number; payment_method_id: string; issuer_id?: string | null };
export type CardResult = {
  id: number; status: string; status_detail: string;
  three_ds_info?: { external_resource_url: string; creq: string } | null;
};

/** Cartão digitado no próprio site: o token vem dos campos seguros do Mercado Pago (a loja nunca vê o cartão). */
export async function createCardPayment(o: OrderInfo, c: CardInput) {
  const [first, ...rest] = o.name.trim().split(/\s+/);
  return mp<CardResult>("/v1/payments", {
    method: "POST",
    idempotency: `card-${o.id}`,
    // Sem limite de tempo: se desistíssemos no meio, o pedido seria descartado com o cartão já cobrado
    timeout: false,
    body: JSON.stringify({
      transaction_amount: Number(o.total),
      token: c.token,
      installments: c.installments,
      payment_method_id: c.payment_method_id,
      ...(c.issuer_id ? { issuer_id: Number(c.issuer_id) } : {}),
      description: `Pedido DUA #${o.number}`,
      statement_descriptor: "DUA",
      external_reference: o.id,
      notification_url: notificationUrl(),
      // Quando o banco pede, a cliente confirma no app do banco sem sair do site
      three_d_secure_mode: "optional",
      payer: { email: o.email, first_name: first, last_name: rest.join(" ") || first, identification: { type: "CPF", number: o.cpf } },
    }),
  });
}

/** Motivo da recusa do cartão, em palavras para a cliente. */
export function cardRejectMessage(detail: string) {
  const m: Record<string, string> = {
    cc_rejected_bad_filled_card_number: "Confira o número do cartão.",
    cc_rejected_bad_filled_date: "Confira a validade do cartão.",
    cc_rejected_bad_filled_security_code: "Confira o código de segurança (CVV).",
    cc_rejected_bad_filled_other: "Confira os dados do cartão.",
    cc_rejected_insufficient_amount: "O cartão não tem limite suficiente para esta compra.",
    cc_rejected_call_for_authorize: "O banco pediu para autorizar esta compra. Ligue para o seu banco e tente de novo.",
    cc_rejected_card_disabled: "Este cartão está bloqueado ou desativado. Fale com o banco ou use outro cartão.",
    cc_rejected_duplicated_payment: "Você já fez um pagamento igual há pouco. Confira seu e-mail antes de tentar de novo.",
    cc_rejected_invalid_installments: "Este cartão não aceita esse número de parcelas. Escolha outro.",
    cc_rejected_max_attempts: "Muitas tentativas com este cartão. Use outro cartão ou pague com Pix.",
    cc_rejected_high_risk: "O pagamento não foi aprovado pela análise de segurança. Tente outro cartão ou pague com Pix.",
    cc_rejected_card_type_not_allowed: "Este tipo de cartão não é aceito. Use um cartão de crédito.",
  };
  return m[detail] ?? "O pagamento não foi aprovado. Tente outro cartão ou pague com Pix.";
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
