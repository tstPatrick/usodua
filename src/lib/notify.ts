import "server-only";
import { createPublicClient, serverSecret } from "@/lib/supabase/server";
import { brl } from "@/lib/format";
import { PAYMENT_LABEL } from "@/lib/types";

type Sub = { endpoint: string; p256dh: string; auth: string };
type Targets = { vapid_public: string | null; vapid_private_jwk: string | null; resend_api_key: string | null; email: string | null; subs: Sub[] };
type SaleOrder = {
  id: string; number: number; total: number; payment_method: string; customer_name: string; district: string; city: string;
  items: { name: string; color: string; size: string; quantity: number }[];
};
export type PushMessage = { title: string; body: string; url: string; tag?: string };

const enc = new TextEncoder();
const b64u = (b: ArrayBuffer | Uint8Array) => Buffer.from(b instanceof Uint8Array ? b : new Uint8Array(b)).toString("base64url");
const fromB64u = (s: string) => new Uint8Array(Buffer.from(s, "base64url"));
const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};
const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL ?? "https://usodua.eservicos.workers.dev").replace(/\/$/, "");

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, bytes: number) {
  const key = await crypto.subtle.importKey("raw", ikm as BufferSource, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: salt as BufferSource, info: info as BufferSource }, key, bytes * 8));
}

/** Criptografa a mensagem para o aparelho (RFC 8291, aes128gcm). */
export async function encryptPush(payload: Uint8Array, p256dh: string, authSecret: string) {
  const uaPublic = fromB64u(p256dh);
  const auth = fromB64u(authSecret);
  const local = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
  const asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", local.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", uaPublic as BufferSource, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, local.privateKey, 256));
  const ikm = await hkdf(auth, ecdh, concat(enc.encode("WebPush: info\0"), uaPublic, asPublic), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const aes = await crypto.subtle.importKey("raw", cek as BufferSource, "AES-GCM", false, ["encrypt"]);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce as BufferSource }, aes, concat(payload, new Uint8Array([2])) as BufferSource));
  const header = new Uint8Array(21);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096);
  header[20] = asPublic.length;
  return concat(header, asPublic, cipher);
}

/** Assinatura VAPID: prova para o serviço de notificação que a mensagem vem da loja. */
async function vapidAuth(endpoint: string, publicKey: string, privateJwk: string) {
  const jwk = JSON.parse(privateJwk) as JsonWebKey;
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const head = b64u(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = b64u(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: siteUrl() })));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(`${head}.${claims}`));
  return `vapid t=${head}.${claims}.${b64u(sig)}, k=${publicKey}`;
}

async function sendPush(t: Targets, msg: PushMessage) {
  if (!t.vapid_public || !t.vapid_private_jwk || !t.subs.length) return { sent: 0, failed: 0 };
  const payload = enc.encode(JSON.stringify(msg));
  let sent = 0, failed = 0;
  await Promise.all(t.subs.map(async (s) => {
    try {
      const body = await encryptPush(payload, s.p256dh, s.auth);
      const res = await fetch(s.endpoint, {
        method: "POST",
        headers: {
          Authorization: await vapidAuth(s.endpoint, t.vapid_public!, t.vapid_private_jwk!),
          "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "86400", Urgency: "high",
        },
        body: body as BodyInit,
        signal: AbortSignal.timeout(8_000),
      });
      if (res.status === 404 || res.status === 410) {
        await createPublicClient().rpc("drop_push_subscription", { p_secret: serverSecret(), p_endpoint: s.endpoint });
        failed++;
      } else if (res.ok) sent++;
      else failed++;
    } catch { failed++; }
  }));
  return { sent, failed };
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

async function sendEmail(t: Targets, subject: string, html: string) {
  if (!t.resend_api_key || !t.email) return { sent: false, error: "sem e-mail configurado" };
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${t.resend_api_key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: "Loja DUA <onboarding@resend.dev>", to: [t.email], subject, html }),
    signal: AbortSignal.timeout(8_000),
  }).catch(() => null);
  if (!res) return { sent: false as const, error: "o serviço de e-mail não respondeu" };
  if (res.ok) return { sent: true as const };
  const err = await res.json().catch(() => ({})) as { message?: string };
  return { sent: false as const, error: err.message ?? `erro ${res.status}` };
}

function emailHtml(title: string, lines: string[], url: string, cta: string) {
  return `<div style="font-family:Arial,sans-serif;color:#4a2a33;max-width:520px">
  <h2 style="color:#5e1a33;margin:0 0 12px">${esc(title)}</h2>
  ${lines.map((l) => `<p style="margin:0 0 6px">${esc(l)}</p>`).join("")}
  <p style="margin:18px 0"><a href="${esc(url)}" style="background:#b04f6b;color:#fff;padding:10px 18px;border-radius:999px;text-decoration:none;font-weight:bold">${esc(cta)}</a></p>
  <p style="font-size:12px;color:#6b4651">Aviso automático da loja DUA.</p></div>`;
}

async function targets(): Promise<Targets | null> {
  const { data } = await createPublicClient().rpc("notify_targets", { p_secret: serverSecret() });
  return (data as Targets | null) ?? null;
}

/** Pagamento aprovado: avisa no celular e por e-mail, uma vez por pedido. Nunca lança erro. */
export async function notifySale(orderId: string) {
  try {
    const { data } = await createPublicClient().rpc("claim_sale_notification", { p_secret: serverSecret(), p_order_id: orderId });
    const o = data as SaleOrder | null;
    if (!o) return;
    const t = await targets();
    if (!t) return;
    const pieces = o.items.reduce((n, i) => n + i.quantity, 0);
    const first = o.customer_name.split(" ")[0];
    const pay = PAYMENT_LABEL[o.payment_method] ?? o.payment_method;
    const url = `${siteUrl()}/admin/pedidos/${o.id}`;
    await Promise.all([
      sendPush(t, {
        title: `Nova venda! Pedido #${o.number}`,
        body: `${first} · ${brl(Number(o.total))} · ${pay} aprovado\n${pieces} ${pieces === 1 ? "peça" : "peças"} · ${o.district}`,
        url, tag: `venda-${o.number}`,
      }),
      sendEmail(t, `Nova venda: pedido #${o.number} (${brl(Number(o.total))})`, emailHtml(
        `Nova venda: pedido #${o.number}`,
        [`Pagamento aprovado (${pay}): ${brl(Number(o.total))}.`, `${o.customer_name} · ${o.district}, ${o.city}`,
          ...o.items.map((i) => `• ${i.name} · ${i.color} · ${i.size} · ${i.quantity}x`)],
        url, "Abrir o pedido")),
    ]);
  } catch (e) {
    console.error("aviso de venda falhou", e);
  }
}

/** Botão "Enviar aviso de teste" do painel. */
export async function notifyTest() {
  const t = await targets();
  if (!t) return { push: { sent: 0, failed: 0 }, email: { sent: false, error: "configuração não encontrada" } };
  const url = `${siteUrl()}/admin/pedidos`;
  const [push, email] = await Promise.all([
    sendPush(t, { title: "Aviso de teste da DUA", body: "Tudo certo! É assim que você vai saber de cada venda.", url, tag: "teste" }),
    sendEmail(t, "Aviso de teste da loja DUA", emailHtml("Aviso de teste", ["Tudo certo! É assim que você vai receber o aviso de cada venda aprovada."], url, "Abrir o painel")),
  ]);
  return { push, email };
}
