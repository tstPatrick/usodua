"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/** Botão de lixeira da lista de produtos: pede confirmação, apaga o produto e depois as fotos. */
export default function DeleteProductButton({ id, name, paths }: { id: string; name: string; paths: string[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function remove() {
    if (!confirm(`Excluir "${name}" definitivamente?\n\nO produto sai da loja e do painel. Pedidos antigos continuam guardados.`)) return;
    setBusy(true);
    const supabase = createClient();
    const { error } = await supabase.from("products").delete().eq("id", id);
    if (error) { setBusy(false); alert(`Não foi possível excluir: ${error.message}`); return; }
    if (paths.length) await supabase.storage.from("produtos").remove(paths);
    router.refresh();
  }

  return (
    <button type="button" onClick={remove} disabled={busy} aria-label={`Excluir ${name}`} title="Excluir produto"
      className="inline-flex items-center gap-1.5 h-10 px-3 rounded-full text-sm text-red-700 hover:bg-red-50 disabled:opacity-50">
      <svg viewBox="0 0 24 24" className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
      </svg>
      {busy ? "Excluindo…" : "Excluir"}
    </button>
  );
}
