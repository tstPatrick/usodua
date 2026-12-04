import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { brl } from "@/lib/format";
import OrderManage from "@/components/admin/OrderManage";
import { SelectAll, SelectBar, SelectOrder } from "@/components/admin/LabelSelect";
import { ORDER_STATUS, PAYMENT_LABEL, STATUS_COLOR, type OrderStatus } from "@/lib/types";


export default async function PedidosPage({ searchParams }: { searchParams: Promise<{ status?: string; arquivados?: string }> }) {
  const { status, arquivados } = await searchParams;
  const archived = arquivados === "1";
  const supabase = await createClient();
  let q = supabase.from("orders").select("id, number, customer_name, city, state, total, status, payment_method, created_at, archived_at").order("created_at", { ascending: false }).limit(200);
  q = archived ? q.not("archived_at", "is", null) : q.is("archived_at", null);
  if (status && status in ORDER_STATUS) q = q.eq("status", status);
  const { data: orders } = await q;
  const { count: paid } = await supabase.from("orders").select("id", { count: "exact", head: true }).eq("status", "pago").is("archived_at", null);

  return (
    <div className="flex flex-col gap-6 max-w-6xl pb-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="h-serif text-4xl">Pedidos</h1>
        <Link href="/admin/pedidos/etiquetas?status=pago" className="btn-outline">Etiquetas de envio{paid ? ` (${paid} pagos)` : ""}</Link>
      </div>
      <nav aria-label="Filtrar por status" className="flex flex-wrap gap-2">
        <Link href="/admin/pedidos" className={`rounded-full px-4 py-2 text-sm border ${!status && !archived ? "bg-wine text-white border-wine" : "border-line bg-white text-wine"}`}>Todos</Link>
        {Object.entries(ORDER_STATUS).map(([k, v]) => (
          <Link key={k} href={`/admin/pedidos?status=${k}${archived ? "&arquivados=1" : ""}`} className={`rounded-full px-4 py-2 text-sm border ${status === k ? "bg-wine text-white border-wine" : "border-line bg-white text-wine"}`}>{v}</Link>
        ))}
        <Link href="/admin/pedidos?arquivados=1" className={`rounded-full px-4 py-2 text-sm border ${archived && !status ? "bg-wine text-white border-wine" : "border-line bg-white text-wine"}`}>Arquivados</Link>
      </nav>
      <p className="text-sm text-muted -mt-2">Para imprimir etiquetas de vários pedidos de uma vez, marque as caixinhas e toque em <b>Gerar etiquetas</b>. No papel A4 cabem 4 por folha.</p>
      {archived && <p className="text-sm text-muted -mt-2">Mostrando pedidos arquivados. <Link href="/admin/pedidos" className="text-rose-dark underline">Voltar para os pedidos ativos</Link></p>}
      <div className="card relative overflow-x-auto">
        <table className="w-full text-left text-[15px]">
          <thead className="text-sm text-muted border-b border-line"><tr>
            <th className="p-3 w-10"><SelectAll /></th><th className="p-3">Pedido</th><th className="p-3">Cliente</th><th className="p-3">Data</th><th className="p-3">Pagamento</th><th className="p-3">Total</th><th className="p-3">Status</th><th className="p-3"><span className="sr-only">Ações</span></th>
          </tr></thead>
          <tbody>
            {orders?.map((o) => (
              <tr key={o.id} className="border-b border-line last:border-0 hover:bg-blush/40">
                <td className="p-3">{o.status !== "cancelado" && <SelectOrder id={o.id} number={o.number} />}</td>
                <td className="p-3"><Link href={`/admin/pedidos/${o.id}`} className="font-semibold text-wine hover:text-rose">#{o.number}</Link></td>
                <td className="p-3">{o.customer_name}<span className="block text-xs text-muted">{o.city}/{o.state}</span></td>
                <td className="p-3 text-sm">{new Date(o.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</td>
                <td className="p-3 text-sm">{PAYMENT_LABEL[o.payment_method]}</td>
                <td className="p-3 text-sm font-semibold">{brl(o.total)}</td>
                <td className="p-3"><span className={`rounded-full px-3 py-1 text-xs font-medium ${STATUS_COLOR[o.status]}`}>{ORDER_STATUS[o.status as OrderStatus]}</span></td>
                <td className="p-3"><OrderManage compact id={o.id} number={o.number} status={o.status} archived={!!o.archived_at} /></td>
              </tr>
            ))}
            {!orders?.length && <tr><td colSpan={8} className="p-8 text-center text-muted">Nenhum pedido aqui.</td></tr>}
          </tbody>
        </table>
      </div>
      <SelectBar />
    </div>
  );
}
