"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Props = { id: string; number: number; status: string; archived: boolean; compact?: boolean };

/** Botões de arquivar/desarquivar e excluir pedido. */
export default function OrderManage({ id, number, status, archived, compact }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function toggleArchive() {
    setBusy(true); setErr("");
    const { error } = await createClient().from("orders").update({ archived_at: archived ? null : new Date().toISOString() }).eq("id", id);
    setBusy(false);
    if (error) return setErr(error.message);
    if (!compact) router.push("/admin/pedidos" + (archived ? "" : "?arquivados=1"));
    router.refresh();
  }

  async function remove() {
    const paid = !["aguardando_pagamento", "cancelado"].includes(status);
    const text = paid
      ? `O pedido #${number} já foi pago. Excluir apaga o registro para sempre e o estoque não volta.\n\nPara só tirar da lista, use “Arquivar”.\n\nExcluir mesmo assim?`
      : `Excluir o pedido #${number} para sempre? Essa ação não pode ser desfeita.`;
    if (!confirm(text)) return;
    setBusy(true); setErr("");
    const { error } = await createClient().from("orders").delete().eq("id", id);
    setBusy(false);
    if (error) return setErr(error.message);
    if (!compact) router.push("/admin/pedidos");
    router.refresh();
  }

  const archiveLabel = archived ? "Desarquivar" : "Arquivar";
  if (compact) {
    return (
      <div className="flex items-center gap-1 justify-end">
        <button type="button" onClick={toggleArchive} disabled={busy} aria-label={`${archiveLabel} pedido #${number}`}
          className="h-9 px-3 rounded-full text-sm text-wine hover:bg-blush disabled:opacity-40">{archiveLabel}</button>
        <button type="button" onClick={remove} disabled={busy} aria-label={`Excluir pedido #${number}`}
          className="h-9 px-3 rounded-full text-sm text-red-700 hover:bg-red-50 disabled:opacity-40">Excluir</button>
        {err && <span role="alert" className="text-xs text-red-700">{err}</span>}
      </div>
    );
  }
  return (
    <div className="card p-5 flex flex-col gap-3">
      <h2 className="font-semibold text-wine">Organizar</h2>
      <p className="text-sm text-muted">{archived ? "Este pedido está arquivado." : "Arquivar tira o pedido da lista principal sem apagar nada."}</p>
      <button type="button" className="btn-outline" onClick={toggleArchive} disabled={busy}>{archiveLabel} pedido</button>
      <button type="button" className="btn h-12 text-red-700 hover:bg-red-50" onClick={remove} disabled={busy}>Excluir pedido</button>
      {err && <p role="alert" className="text-sm text-red-700">Erro: {err}</p>}
    </div>
  );
}
