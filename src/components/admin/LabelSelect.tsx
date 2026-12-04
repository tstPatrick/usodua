"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const BOX = 'input[data-etiqueta]';

/** Caixinha "marcar todos" no cabeçalho da tabela. */
export function SelectAll() {
  return (
    <input type="checkbox" aria-label="Marcar todos os pedidos para etiqueta" className="w-5 h-5 accent-[#b04f6b] cursor-pointer"
      onChange={(e) => {
        document.querySelectorAll<HTMLInputElement>(BOX).forEach((b) => { b.checked = e.target.checked; });
        document.dispatchEvent(new Event("etiquetas"));
      }} />
  );
}

/** Caixinha de cada pedido. */
export function SelectOrder({ id, number }: { id: string; number: number }) {
  return (
    <input type="checkbox" data-etiqueta={id} aria-label={`Marcar pedido #${number} para etiqueta`} className="w-5 h-5 accent-[#b04f6b] cursor-pointer"
      onChange={() => document.dispatchEvent(new Event("etiquetas"))} />
  );
}

/** Barra fixa que aparece quando há pedidos marcados. */
export function SelectBar() {
  const router = useRouter();
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => {
    const read = () => setIds([...document.querySelectorAll<HTMLInputElement>(BOX)].filter((b) => b.checked).map((b) => b.dataset.etiqueta!));
    document.addEventListener("etiquetas", read);
    read();
    return () => document.removeEventListener("etiquetas", read);
  }, []);
  if (!ids.length) return null;
  const clear = () => {
    document.querySelectorAll<HTMLInputElement>('input[type=checkbox]').forEach((b) => { b.checked = false; });
    setIds([]);
  };
  const sheets = Math.ceil(ids.length / 4);
  return (
    <div className="fixed bottom-0 left-0 right-0 md:left-60 z-20 bg-white/95 backdrop-blur border-t border-line px-4 sm:px-8 py-3 pb-[max(12px,env(safe-area-inset-bottom))] flex flex-wrap items-center gap-3" role="region" aria-label="Pedidos marcados">
      <p className="text-[15px] text-wine mr-auto">
        <strong>{ids.length} {ids.length === 1 ? "pedido marcado" : "pedidos marcados"}</strong>
        <span className="text-muted text-sm block sm:inline sm:ml-2">no A4: {sheets} {sheets === 1 ? "folha" : "folhas"}</span>
      </p>
      <button type="button" className="btn h-11 px-4 text-wine hover:bg-blush" onClick={clear}>Desmarcar</button>
      <button type="button" className="btn-primary h-11" onClick={() => router.push(`/admin/pedidos/etiquetas?ids=${ids.join(",")}`)}>Gerar etiquetas</button>
    </div>
  );
}
