import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { brl, onlyDigits } from "@/lib/format";
import { ORDER_STATUS, PAYMENT_LABEL, STATUS_COLOR, type OrderStatus } from "@/lib/types";
import OrderActions from "@/components/admin/OrderActions";
import OrderManage from "@/components/admin/OrderManage";

export default async function PedidoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: o } = await supabase.from("orders").select("*, order_items(*)").eq("id", id).maybeSingle();
  if (!o) notFound();
  const phone = onlyDigits(o.customer_phone);
  const wa = `https://wa.me/55${phone}?text=${encodeURIComponent(`Olá, ${o.customer_name.split(" ")[0]}! Aqui é da DUA, sobre o seu pedido #${o.number}.`)}`;

  return (
    <div className="flex flex-col gap-6 max-w-6xl">
      <Link href="/admin/pedidos" className="text-sm text-rose-dark hover:underline">← Pedidos</Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="h-serif text-4xl">Pedido #{o.number}</h1>
        <span className={`rounded-full px-3 py-1 text-sm font-medium ${STATUS_COLOR[o.status]}`}>{ORDER_STATUS[o.status as OrderStatus]}</span>
      </div>
      <div className="grid lg:grid-cols-[1fr_340px] gap-6 items-start">
        <div className="flex flex-col gap-6">
          <section className="card p-5">
            <h2 className="font-semibold text-wine mb-3">Itens</h2>
            <ul className="divide-y divide-line">
              {o.order_items.map((i: { id: string; image_url: string | null; name: string; color: string; size: string; sku: string; quantity: number; unit_price: number }) => (
                <li key={i.id} className="flex gap-3 py-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {i.image_url ? <img src={i.image_url} alt="" className="w-14 h-16 rounded-lg object-cover" /> : <span className="w-14 h-16 rounded-lg bg-blush" />}
                  <div className="flex-1">
                    <p className="font-medium text-wine">{i.name}</p>
                    <p className="text-sm text-muted">{i.color} · {i.size} · SKU {i.sku}</p>
                  </div>
                  <p className="text-sm text-right">{i.quantity} × {brl(i.unit_price)}<br /><strong>{brl(i.quantity * i.unit_price)}</strong></p>
                </li>
              ))}
            </ul>
            <dl className="mt-3 border-t border-line pt-3 text-sm grid grid-cols-2 gap-y-1">
              <dt>Subtotal</dt><dd className="text-right">{brl(o.subtotal)}</dd>
              {Number(o.discount) > 0 && <><dt>Descontos {o.coupon_code ? `(cupom ${o.coupon_code})` : ""}</dt><dd className="text-right">− {brl(o.discount)}</dd></>}
              <dt>Frete {o.shipping_service ? `(${o.shipping_service})` : ""}</dt><dd className="text-right">{Number(o.shipping) === 0 ? "Grátis" : brl(o.shipping)}</dd>
              <dt className="font-semibold text-wine text-base">Total</dt><dd className="text-right font-semibold text-wine text-base">{brl(o.total)}</dd>
            </dl>
          </section>
          <div className="grid sm:grid-cols-2 gap-6">
            <section className="card p-5 text-sm leading-relaxed">
              <h2 className="font-semibold text-wine mb-2 text-base">Cliente</h2>
              <p>{o.customer_name}</p><p>CPF {o.customer_cpf}</p><p>{o.customer_email}</p><p>{o.customer_phone}</p>
              <a href={wa} target="_blank" className="inline-block mt-2 text-rose-dark font-medium hover:underline">Chamar no WhatsApp ↗</a>
            </section>
            <section className="card p-5 text-sm leading-relaxed">
              <h2 className="font-semibold text-wine mb-2 text-base">Entrega</h2>
              <p>{o.street}, {o.street_number}{o.complement ? ` — ${o.complement}` : ""}</p>
              <p>{o.district} · {o.city}/{o.state}</p><p>CEP {o.cep}</p>
              {o.tracking_code && <p className="mt-2">Rastreio: <strong>{o.tracking_code}</strong></p>}
            </section>
          </div>
          <section className="card p-5 text-sm">
            <h2 className="font-semibold text-wine mb-2 text-base">Pagamento</h2>
            <p>{PAYMENT_LABEL[o.payment_method]} · criado em {new Date(o.created_at).toLocaleString("pt-BR")}</p>
            {o.paid_at && <p>Pago em {new Date(o.paid_at).toLocaleString("pt-BR")}</p>}
            {o.mp_payment_id && <p>Mercado Pago: pagamento {o.mp_payment_id} ({o.mp_status})</p>}
          </section>
        </div>
        <div className="flex flex-col gap-6">
          {o.status !== "cancelado" && (
            <div className="flex flex-col gap-1">
              <Link href={`/admin/pedidos/etiquetas?ids=${o.id}`} className={`${o.status === "aguardando_pagamento" ? "btn-outline" : "btn-primary"} w-full`}>Imprimir etiqueta de envio</Link>
              {o.status === "aguardando_pagamento" && <p className="text-xs text-muted text-center">Este pedido ainda não foi pago. Confira antes de enviar.</p>}
            </div>
          )}
          <OrderActions id={o.id} status={o.status} tracking={o.tracking_code} notes={o.notes} />
          <OrderManage id={o.id} number={o.number} status={o.status} archived={!!o.archived_at} />
        </div>
      </div>
    </div>
  );
}
