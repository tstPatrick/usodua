"use client";
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { brl } from "@/lib/format";

type Coupon = { id: string; code: string; kind: "percent" | "fixed"; value: number; min_subtotal: number; max_uses: number | null; uses: number; expires_at: string | null; active: boolean };

export default function CuponsPage() {
  const supabase = createClient();
  const [list, setList] = useState<Coupon[]>([]);
  const [f, setF] = useState({ code: "", kind: "percent", value: "", min_subtotal: "", max_uses: "", expires_at: "" });
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    const { data } = await createClient().from("coupons").select("*").order("created_at", { ascending: false });
    setList(data ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase.from("coupons").insert({
      code: f.code.trim().toUpperCase(), kind: f.kind, value: Number(f.value.replace(",", ".")),
      min_subtotal: Number(f.min_subtotal.replace(",", ".") || 0), max_uses: f.max_uses ? Number(f.max_uses) : null,
      expires_at: f.expires_at ? new Date(`${f.expires_at}T23:59:59-03:00`).toISOString() : null,
    });
    setMsg(error ? (error.code === "23505" ? "Esse cupom já existe." : `Erro: ${error.message}`) : "Cupom criado.");
    if (!error) setF({ code: "", kind: "percent", value: "", min_subtotal: "", max_uses: "", expires_at: "" });
    load();
  }

  return (
    <div className="flex flex-col gap-6 max-w-4xl">
      <h1 className="h-serif text-4xl">Cupons de desconto</h1>
      <form onSubmit={add} className="card p-5 grid sm:grid-cols-3 gap-4 items-end">
        <label><span className="label">Código</span><input required className="input uppercase" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase().replace(/\s/g, "") })} placeholder="BEMVINDA10" /></label>
        <label><span className="label">Tipo</span>
          <select className="input" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}><option value="percent">% de desconto</option><option value="fixed">Valor fixo (R$)</option></select>
        </label>
        <label><span className="label">{f.kind === "percent" ? "Desconto (%)" : "Desconto (R$)"}</span><input required inputMode="decimal" className="input" value={f.value} onChange={(e) => setF({ ...f, value: e.target.value })} placeholder="10" /></label>
        <label><span className="label">Compra mínima (R$)</span><input inputMode="decimal" className="input" value={f.min_subtotal} onChange={(e) => setF({ ...f, min_subtotal: e.target.value })} placeholder="0" /></label>
        <label><span className="label">Limite de usos</span><input inputMode="numeric" className="input" value={f.max_uses} onChange={(e) => setF({ ...f, max_uses: e.target.value })} placeholder="Sem limite" /></label>
        <label><span className="label">Válido até</span><input type="date" className="input" value={f.expires_at} onChange={(e) => setF({ ...f, expires_at: e.target.value })} /></label>
        <button className="btn-primary sm:col-span-3 justify-self-start">Criar cupom</button>
        {msg && <p role="status" className="text-sm text-muted sm:col-span-3">{msg}</p>}
      </form>
      <div className="card relative overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="text-muted border-b border-line"><tr><th className="p-3">Cupom</th><th className="p-3">Desconto</th><th className="p-3">Mínimo</th><th className="p-3">Usos</th><th className="p-3">Validade</th><th className="p-3">Ativo</th><th className="p-3"><span className="sr-only">Ações</span></th></tr></thead>
          <tbody>
            {list.map((c) => (
              <tr key={c.id} className="border-b border-line last:border-0">
                <td className="p-3 font-semibold text-wine">{c.code}</td>
                <td className="p-3">{c.kind === "percent" ? `${Number(c.value)}%` : brl(c.value)}</td>
                <td className="p-3">{Number(c.min_subtotal) ? brl(c.min_subtotal) : "—"}</td>
                <td className="p-3">{c.uses}{c.max_uses ? ` / ${c.max_uses}` : ""}</td>
                <td className="p-3">{c.expires_at ? new Date(c.expires_at).toLocaleDateString("pt-BR") : "—"}</td>
                <td className="p-3"><input type="checkbox" aria-label={`Ativar ${c.code}`} className="w-5 h-5 accent-[#b04f6b]" checked={c.active} onChange={async (e) => { await supabase.from("coupons").update({ active: e.target.checked }).eq("id", c.id); load(); }} /></td>
                <td className="p-3"><button className="text-red-700 hover:underline" onClick={async () => { if (confirm(`Excluir ${c.code}?`)) { await supabase.from("coupons").delete().eq("id", c.id); load(); } }}>Excluir</button></td>
              </tr>
            ))}
            {!list.length && <tr><td colSpan={7} className="p-6 text-center text-muted">Nenhum cupom.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
