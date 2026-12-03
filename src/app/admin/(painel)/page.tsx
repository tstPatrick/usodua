import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { brl } from "@/lib/format";
import { ORDER_STATUS, type OrderStatus } from "@/lib/types";

export default async function AdminHome() {
  const supabase = await createClient();
  const since = new Date(); since.setDate(since.getDate() - 30);
  const [{ count: waiting }, { count: toShip }, { count: products }, { data: paid }, { data: low }, { data: recent }] = await Promise.all([
    supabase.from("orders").select("id", { count: "exact", head: true }).is("archived_at", null).eq("status", "aguardando_pagamento"),
    supabase.from("orders").select("id", { count: "exact", head: true }).is("archived_at", null).in("status", ["pago", "em_separacao"]),
    supabase.from("products").select("id", { count: "exact", head: true }).eq("active", true),
    supabase.from("orders").select("total").not("paid_at", "is", null).gte("paid_at", since.toISOString()),
    supabase.from("product_variants").select("id, color, size, stock, products(name, id)").lte("stock", 2).order("stock").limit(8),
    supabase.from("orders").select("id, number, customer_name, total, status, created_at").is("archived_at", null).order("created_at", { ascending: false }).limit(6),
  ]);
  const revenue = (paid ?? []).reduce((s, o) => s + Number(o.total), 0);

  const cards = [
    { label: "Vendas pagas (30 dias)", value: brl(revenue) },
    { label: "Pedidos para enviar", value: String(toShip ?? 0), href: "/admin/pedidos?status=pago" },
    { label: "Aguardando pagamento", value: String(waiting ?? 0), href: "/admin/pedidos?status=aguardando_pagamento" },
    { label: "Produtos no site", value: String(products ?? 0), href: "/admin/produtos" },
  ];

  return (
    <div className="flex flex-col gap-8 max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="h-serif text-4xl">Olá! Este é o painel da DUA</h1>
        <Link href="/admin/produtos/novo" className="btn-primary">+ Cadastrar produto</Link>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c) => {
          const inner = (<><span className="text-sm text-muted">{c.label}</span><strong className="text-2xl font-semibold text-wine">{c.value}</strong></>);
          return c.href
            ? <Link key={c.label} href={c.href} className="card p-5 flex flex-col gap-1 hover:border-rose-light">{inner}</Link>
            : <div key={c.label} className="card p-5 flex flex-col gap-1">{inner}</div>;
        })}
      </div>
      <div className="grid lg:grid-cols-2 gap-6">
        <section className="card p-5">
          <h2 className="font-semibold text-wine mb-3">Últimos pedidos</h2>
          {recent?.length ? (
            <ul className="divide-y divide-line">
              {recent.map((o) => (
                <li key={o.id}>
                  <Link href={`/admin/pedidos/${o.id}`} className="flex justify-between gap-3 py-2.5 hover:text-rose">
                    <span>#{o.number} · {o.customer_name}</span>
                    <span className="text-sm text-muted">{ORDER_STATUS[o.status as OrderStatus]} · {brl(o.total)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className="text-muted text-sm">Nenhum pedido ainda.</p>}
        </section>
        <section className="card p-5">
          <h2 className="font-semibold text-wine mb-3">Estoque baixo (2 ou menos)</h2>
          {low?.length ? (
            <ul className="divide-y divide-line">
              {low.map((v) => {
                const p = v.products as unknown as { name: string; id: string } | null;
                return (
                  <li key={v.id}>
                    <Link href={`/admin/produtos/${p?.id}`} className="flex justify-between gap-3 py-2.5 hover:text-rose">
                      <span>{p?.name} · {v.color} · {v.size}</span>
                      <span className={`text-sm font-semibold ${v.stock === 0 ? "text-red-700" : "text-rose-dark"}`}>{v.stock === 0 ? "Esgotado" : `${v.stock} un.`}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : <p className="text-muted text-sm">Tudo certo com o estoque.</p>}
        </section>
      </div>
    </div>
  );
}
