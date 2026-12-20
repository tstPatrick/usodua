import { after, NextResponse } from "next/server";
import { createPublicClient, serverSecret } from "@/lib/supabase/server";
import { getPayment, mpEnabled, validWebhookSignature } from "@/lib/mercadopago";
import { notifySale } from "@/lib/notify";

export async function POST(req: Request) {
  if (!mpEnabled()) return NextResponse.json({ ok: false }, { status: 503 });
  const url = new URL(req.url);
  const body = await req.json().catch(() => ({}));
  const type = body?.type ?? url.searchParams.get("type") ?? url.searchParams.get("topic");
  const dataId = String(body?.data?.id ?? url.searchParams.get("data.id") ?? url.searchParams.get("id") ?? "");
  if (type !== "payment" || !dataId) return NextResponse.json({ ignored: true });
  if (!validWebhookSignature(req.headers, dataId)) return NextResponse.json({ error: "assinatura inválida" }, { status: 401 });

  // O status vem sempre da API do Mercado Pago, nunca do corpo da notificação
  const payment = await getPayment(dataId);
  if (!payment.external_reference) return NextResponse.json({ ignored: true });
  const { error } = await createPublicClient().rpc("apply_payment_status", {
    p_secret: serverSecret(), p_order_id: payment.external_reference, p_mp_status: payment.status, p_payment_id: String(payment.id),
  });
  // Pedido excluído no painel: confirma o recebimento para o Mercado Pago parar de reenviar
  if (error?.message.includes("pedido nao encontrado")) return NextResponse.json({ ignored: true });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  // Pagamento aprovado: avisa a loja (no celular e por e-mail), uma vez por pedido
  if (payment.status === "approved") after(() => notifySale(payment.external_reference!));
  return NextResponse.json({ ok: true });
}
