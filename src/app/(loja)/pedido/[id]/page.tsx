import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createPublicClient } from "@/lib/supabase/server";
import { brl } from "@/lib/format";
import { ORDER_STATUS, PAYMENT_LABEL, type OrderStatus } from "@/lib/types";
import { CopyPix, OrderLive } from "@/components/loja/OrderLive";
import { SwapIcon } from "@/components/loja/Icons";
import { getSettings } from "@/lib/catalog";
import { DEFAULT_EXCHANGE_DEADLINE } from "@/lib/exchange";
import ReviewForm from "@/components/loja/ReviewForm";
import type { OrderReview } from "@/lib/reviews";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Meu pedido", robots: { index: false } };

type Order = {
  id: string; number: number; status: OrderStatus; payment_method: string; subtotal: number; discount: number; shipping: number; total: number;
  customer_name: string; pix_qr: string | null; pix_qr_base64: string | null; pix_expires_at: string | null; tracking_code: string | null;
  items: { name: string; color: string; size: string; quantity: number; unit_price: number; image_url: string | null }[];
};

export default async function PedidoPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string; novo?: string }> }) {
  const { id } = await params;
  const { t, novo } = await searchParams;
  const uuid = /^[0-9a-f-]{36}$/i;
  if (!uuid.test(id) || !t || !uuid.test(t)) notFound();
  const db = createPublicClient();
  const [{ data }, st, { data: rv }] = await Promise.all([
    db.rpc("get_order", { p_id: id, p_token: t }), getSettings(), db.rpc("get_order_review", { p_id: id, p_token: t }),
  ]);
  const review = rv as OrderReview | null;
  if (!data) notFound();
  const o = data as Order;
  const waiting = o.status === "aguardando_pagamento";
  const first = o.customer_name.split(" ")[0];
  const deadline = st.exchange_deadline?.trim() || DEFAULT_EXCHANGE_DEADLINE;
  const delivered = o.status === "entregue";
  const showStrip = ["pago", "em_separacao", "enviado"].includes(o.status);
  const wa = st.whatsapp?.replace(/\D/g, "");
  const waLink = wa ? `https://wa.me/55${wa}?text=${encodeURIComponent(`Olá! Quero trocar o pedido #${o.number}.`)}` : null;

  return (
    <div className="container-dua py-10 max-w-3xl">
      <OrderLive waiting={waiting} isNew={novo === "1"} />
      <div className="text-center flex flex-col items-center gap-3 mb-8">
        <Image src="/img/logo-mark.png" alt="" width={80} height={44} className="h-11 w-auto" />
        <span className="bg-blush text-rose-dark text-xs font-semibold tracking-[0.12em] px-4 py-1.5 rounded-full">PEDIDO #{o.number}</span>
        <h1 className="h-serif text-4xl sm:text-5xl">
          {o.status === "cancelado" ? "Pedido cancelado" : waiting ? `Falta pouco, ${first}!` : `Obrigada, ${first}!`}
        </h1>
        <p className="text-muted max-w-md">
          {waiting && o.payment_method === "pix" && o.pix_qr && "Pague com Pix para confirmar. Abra o app do banco e escaneie o código ou use o copia e cola."}
          {waiting && !o.pix_qr && "Seu pedido foi registrado e está aguardando a confirmação do pagamento."}
          {delivered && "Seu pedido foi entregue. Esperamos que você ame!"}
          {!waiting && !delivered && o.status !== "cancelado" && `Status: ${ORDER_STATUS[o.status]}. Você vai receber as atualizações pelo e-mail e WhatsApp.`}
          {o.status === "cancelado" && "O pagamento não foi concluído. Se quiser, faça o pedido novamente."}
        </p>
      </div>

      {showStrip && (
        <p className="flex items-center gap-2.5 rounded-2xl bg-blush px-4 py-3 mb-6 text-sm">
          <SwapIcon className="w-5 h-5 text-rose shrink-0" />
          <span><b className="text-wine">Troca fácil</b> em até {deadline} após receber · <Link href="/trocas" className="text-rose-dark underline hover:text-rose">ver política</Link></span>
        </p>
      )}

      {delivered && (
        <section aria-labelledby="troca" className="card border-[1.5px] border-rose p-5 sm:p-6 mb-6 flex flex-col gap-3">
          <h2 id="troca" className="flex items-center gap-2 font-semibold text-wine text-lg"><SwapIcon className="w-5 h-5 text-rose" /> Não serviu ou não amou?</h2>
          <p>Você pode trocar em até <b className="text-wine">{deadline}</b> a partir do recebimento. A peça precisa estar com a etiqueta original e sem sinais de uso.</p>
          <div className="flex flex-col sm:flex-row gap-2.5">
            {waLink && <a href={waLink} target="_blank" rel="noopener" className="btn-primary bg-[#1f8f4e]! hover:bg-[#187440]! flex-1 h-12">Pedir troca pelo WhatsApp</a>}
            <Link href="/trocas" className="btn-outline flex-1 h-12">Ver a política completa</Link>
          </div>
          {waLink && <p className="text-xs text-muted">O WhatsApp abre com a mensagem “Quero trocar o pedido #{o.number}”.</p>}
        </section>
      )}

      {delivered && review?.eligible && !review.done && review.items.length > 0 && (
        <ReviewForm orderId={o.id} token={t} items={review.items} firstName={first} />
      )}

      {waiting && o.pix_qr && (
        <section className="card p-6 flex flex-col items-center gap-4 mb-8">
          {o.pix_qr_base64 && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`data:image/png;base64,${o.pix_qr_base64}`} alt="QR Code do Pix" className="w-56 h-56" />
          )}
          {o.pix_expires_at && <p className="text-sm text-muted">Válido até {new Date(o.pix_expires_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" })}</p>}
          <p className="text-2xl font-semibold text-wine">{brl(o.total)}</p>
          <CopyPix code={o.pix_qr} />
          <p className="text-xs text-muted text-center">Esta página atualiza sozinha quando o pagamento for aprovado.</p>
        </section>
      )}

      {o.tracking_code && (
        <p className="card p-4 mb-6 text-center">Código de rastreio: <strong className="text-wine">{o.tracking_code}</strong>{" "}
          <a className="text-rose-dark underline" href={`https://rastreamento.correios.com.br/app/index.php?objeto=${o.tracking_code}`} target="_blank">Rastrear</a></p>
      )}

      <section className="card p-5 sm:p-6">
        <h2 className="font-semibold text-wine mb-3">Resumo</h2>
        <ul className="divide-y divide-line">
          {o.items.map((i, idx) => (
            <li key={idx} className="flex gap-3 py-3 items-center">
              <span className="relative w-14 h-16 rounded-lg overflow-hidden bg-blush shrink-0">{i.image_url && <Image src={i.image_url} alt="" fill sizes="56px" className="object-cover" />}</span>
              <span className="flex-1 text-sm">{i.name}<span className="block text-muted">{i.color} · {i.size} · {i.quantity}x</span></span>
              <span className="text-sm">{brl(i.unit_price * i.quantity)}</span>
            </li>
          ))}
        </ul>
        <dl className="text-sm grid grid-cols-2 gap-y-1 border-t border-line pt-3">
          <dt>Subtotal</dt><dd className="text-right">{brl(o.subtotal)}</dd>
          {Number(o.discount) > 0 && <><dt>Descontos</dt><dd className="text-right">− {brl(o.discount)}</dd></>}
          <dt>Frete</dt><dd className="text-right">{Number(o.shipping) === 0 ? "Grátis" : brl(o.shipping)}</dd>
          <dt className="font-semibold text-wine text-base">Total ({PAYMENT_LABEL[o.payment_method]})</dt><dd className="text-right font-semibold text-wine text-base">{brl(o.total)}</dd>
        </dl>
      </section>
      <p className="text-center mt-6"><Link href="/" className="text-rose-dark font-medium hover:underline">Voltar para a loja</Link></p>
      <p className="text-center text-xs text-muted mt-2">Guarde o link desta página para acompanhar seu pedido.</p>
    </div>
  );
}
