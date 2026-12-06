import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { onlyDigits } from "@/lib/format";
import LabelEditor from "@/components/admin/LabelEditor";
import type { LabelData } from "@/lib/label";
import type { LabelFormat } from "@/lib/types";

const fmtCep = (c: string) => onlyDigits(c).replace(/^(\d{5})(\d{3})$/, "$1-$2");
const fmtPhone = (p: string) => {
  const d = onlyDigits(p);
  return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length === 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : p;
};

export default async function EtiquetasPage({ searchParams }: { searchParams: Promise<{ ids?: string | string[]; status?: string }> }) {
  const { ids, status } = await searchParams;
  const supabase = await createClient();
  let q = supabase.from("orders").select("id, number, customer_name, customer_phone, cep, street, street_number, complement, district, city, state, status, archived_at").order("number");
  const list = [ids ?? ""].flat().join(",").split(",").map((s) => s.trim()).filter((s) => /^[0-9a-f-]{36}$/.test(s)).slice(0, 100);
  if (list.length) q = q.in("id", list);
  else q = q.eq("status", status === "em_separacao" ? "em_separacao" : "pago").is("archived_at", null);
  const [{ data: orders }, { data: s }] = await Promise.all([
    q.limit(100),
    supabase.from("store_settings").select("instagram, label_title, label_message, label_format, exchange_deadline").single(),
  ]);

  const labels: LabelData[] = (orders ?? []).map((o) => ({
    key: o.id, number: o.number, name: o.customer_name,
    street: `${o.street}, ${o.street_number}`,
    district: o.district, city: `${o.city} · ${o.state} · ${fmtCep(o.cep)}`,
    phone: fmtPhone(o.customer_phone), reference: o.complement ?? "",
  }));
  const back = list.length === 1 ? `/admin/pedidos/${list[0]}` : "/admin/pedidos";

  return (
    <div className="flex flex-col gap-6 max-w-6xl">
      <Link href={back} className="text-sm text-rose-dark hover:underline">← {list.length === 1 ? "Voltar ao pedido" : "Pedidos"}</Link>
      <div>
        <h1 className="h-serif text-4xl">{labels.length > 1 ? "Etiquetas de envio" : "Etiqueta de envio"}</h1>
        <p className="text-muted mt-1">Confira os dados, ajuste o que precisar e baixe o PDF para imprimir.</p>
      </div>
      {labels.length ? (
        <LabelEditor labels={labels} defaults={{
          title: s?.label_title ?? "Tire uma foto com sua peça!",
          message: s?.label_message ?? "Poste, marque a gente no Instagram e concorra a descontos incríveis.",
          format: (s?.label_format as LabelFormat) ?? "termica",
          instagram: s?.instagram ?? null,
          exchange: s?.exchange_deadline?.trim() || null,
        }} />
      ) : (
        <div className="card p-10 text-center text-muted flex flex-col gap-2">
          <p>Nenhum pedido pago esperando etiqueta agora.</p>
          <p className="text-sm">Quando um pedido for pago, ele aparece aqui. Para imprimir a etiqueta de um pedido específico, abra o pedido em <Link href="/admin/pedidos" className="text-rose-dark underline">Pedidos</Link> e toque em <b>Imprimir etiqueta de envio</b>.</p>
        </div>
      )}
    </div>
  );
}
