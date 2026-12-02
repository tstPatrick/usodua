"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ORDER_STATUS } from "@/lib/types";

export default function OrderActions({ id, status, tracking, notes }: { id: string; status: string; tracking: string | null; notes: string | null }) {
  const router = useRouter();
  const [s, setS] = useState(status);
  const [t, setT] = useState(tracking ?? "");
  const [n, setN] = useState(notes ?? "");
  const [msg, setMsg] = useState("");
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    const { error } = await createClient().from("orders").update({ status: s, tracking_code: t || null, notes: n || null }).eq("id", id);
    setSaving(false);
    setMsg(error ? `Erro: ${error.message}` : "Pedido atualizado.");
    router.refresh();
  }

  return (
    <div className="card p-5 flex flex-col gap-4">
      <h2 className="font-semibold text-wine">Atualizar pedido</h2>
      <label className="block"><span className="label">Status</span>
        <select className="input" value={s} onChange={(e) => setS(e.target.value)}>
          {Object.entries(ORDER_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      <label className="block"><span className="label">Código de rastreio</span>
        <input className="input" value={t} onChange={(e) => setT(e.target.value.toUpperCase())} placeholder="AA123456789BR" />
      </label>
      <label className="block"><span className="label">Anotações internas</span>
        <textarea className="input h-20 py-2" value={n} onChange={(e) => setN(e.target.value)} />
      </label>
      <button className="btn-primary" onClick={save} disabled={saving}>{saving ? "Salvando..." : "Salvar"}</button>
      {msg && <p role="status" className="text-sm text-muted">{msg}</p>}
      <p className="text-xs text-muted">O status “Pago” é marcado automaticamente quando o Mercado Pago confirma o pagamento.</p>
    </div>
  );
}
