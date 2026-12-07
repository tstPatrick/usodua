"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { brl } from "@/lib/format";
import { deleteProducts } from "@/lib/admin/deleteProducts";

export type ListProduct = {
  id: string; code: string; name: string; price: number; promo_price: number | null; pix_price: number | null;
  active: boolean; category: string | null; stock: number; colors: number; image: string | null; paths: string[];
};

const Dots = () => <span aria-hidden="true" className="text-xl leading-none tracking-wider">⋯</span>;

/** Lista de produtos do painel: cartões no celular, tabela no computador; menu ⋯ e seleção de vários. */
export default function ProductsList({ products }: { products: ListProduct[] }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [list, setList] = useState(products);
  const [menu, setMenu] = useState<string | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState<ListProduct[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => setList(products), [products]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !(e.target as HTMLElement).closest("[data-menu]")) setMenu(null);
    };
    document.addEventListener("click", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("click", close); document.removeEventListener("keydown", close); };
  }, [menu]);

  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const chosen = list.filter((p) => sel.has(p.id));
  const stopSelecting = () => { setSelecting(false); setSel(new Set()); };
  const names = (ps: ListProduct[]) => (ps.length === 1 ? ps[0].name : `${ps.length} produtos`);

  async function setActive(ps: ListProduct[], active: boolean) {
    setBusy(true);
    const { error } = await supabase.from("products").update({ active }).in("id", ps.map((p) => p.id));
    setBusy(false);
    if (error) return setToast({ ok: false, text: `Não foi possível salvar: ${error.message}` });
    setList((l) => l.map((p) => (ps.some((x) => x.id === p.id) ? { ...p, active } : p)));
    setConfirm(null); stopSelecting();
    setToast({ ok: true, text: active ? `${names(ps)} de volta ao site.` : `${names(ps)} ${ps.length === 1 ? "ocultado" : "ocultados"} do site.` });
    router.refresh();
  }

  async function remove(ps: ListProduct[]) {
    setBusy(true);
    const err = await deleteProducts(supabase, ps.map((p) => p.id), ps.flatMap((p) => p.paths));
    setBusy(false);
    if (err) return setToast({ ok: false, text: `Não foi possível excluir: ${err}` });
    setList((l) => l.filter((p) => !ps.some((x) => x.id === p.id)));
    setConfirm(null); stopSelecting();
    setToast({ ok: true, text: `${names(ps)} ${ps.length === 1 ? "excluído" : "excluídos"}.` });
    router.refresh();
  }

  function Menu({ p }: { p: ListProduct }) {
    const open = menu === p.id;
    return (
      <div className="relative" data-menu>
        <button type="button" aria-label={`Ações de ${p.name}`} aria-haspopup="menu" aria-expanded={open} onClick={() => setMenu(open ? null : p.id)}
          className="w-10 h-10 rounded-full grid place-items-center text-wine hover:bg-blush">
          <Dots />
        </button>
        {open && (
          <div role="menu" className="absolute right-0 top-11 z-30 w-48 bg-white rounded-2xl border border-line shadow-[0_12px_32px_-10px_rgba(94,26,51,.35)] overflow-hidden text-[15px]">
            <Link role="menuitem" href={`/admin/produtos/${p.id}`} className="block px-4 py-3 text-wine hover:bg-blush border-b border-line">Editar</Link>
            <button role="menuitem" type="button" disabled={busy} onClick={() => { setMenu(null); setActive([p], !p.active); }} className="block w-full text-left px-4 py-3 text-wine hover:bg-blush border-b border-line">
              {p.active ? "Ocultar do site" : "Mostrar no site"}</button>
            <Link role="menuitem" href={`/admin/produtos/novo?copiar=${p.id}`} className="block px-4 py-3 text-wine hover:bg-blush border-b border-line">Duplicar</Link>
            <button role="menuitem" type="button" onClick={() => { setMenu(null); setConfirm([p]); }} className="block w-full text-left px-4 py-3 text-red-700 hover:bg-red-50">Excluir</button>
          </div>
        )}
      </div>
    );
  }

  const Check = ({ p }: { p: ListProduct }) => (
    <input type="checkbox" className="w-5 h-5 accent-[#b04f6b] shrink-0" checked={sel.has(p.id)} onChange={() => toggle(p.id)} aria-label={`Selecionar ${p.name}`} />
  );
  const Status = ({ p }: { p: ListProduct }) => p.active
    ? <span className="rounded-full bg-[#e5f4e4] text-[#1d5b22] px-2.5 py-0.5 text-xs whitespace-nowrap">No site</span>
    : <span className="rounded-full bg-[#f0efec] text-[#4a4a48] px-2.5 py-0.5 text-xs whitespace-nowrap">Oculto</span>;
  const Stock = ({ p }: { p: ListProduct }) => <span className={p.stock === 0 ? "text-red-700 font-semibold" : ""}>{p.stock === 0 ? "Esgotado" : `${p.stock} un.`}</span>;
  const Thumb = ({ p, w = "w-12 h-14" }: { p: ListProduct; w?: string }) => (
    <span className={`${w} block rounded-lg bg-blush overflow-hidden shrink-0 relative`}>{p.image && <Image src={p.image} alt="" fill sizes="48px" className="object-cover" />}</span>
  );
  const price = (p: ListProduct) => brl(Number(p.promo_price ?? p.price));

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 min-h-10">
        {selecting ? (
          <>
            <span className="text-wine"><b>{sel.size}</b> {sel.size === 1 ? "selecionado" : "selecionados"}</span>
            <button type="button" className="text-sm text-rose-dark underline" onClick={() => setSel(sel.size === list.length ? new Set() : new Set(list.map((p) => p.id)))}>
              {sel.size === list.length ? "Desmarcar todos" : "Selecionar todos"}</button>
            <button type="button" className="btn-outline h-10 px-4 text-sm ml-auto" onClick={stopSelecting}>Cancelar</button>
          </>
        ) : (
          list.length > 0 && <button type="button" className="btn-outline h-10 px-4 text-sm ml-auto" onClick={() => setSelecting(true)}>Selecionar</button>
        )}
      </div>

      {/* Celular: cartões */}
      <ul className="md:hidden flex flex-col gap-2.5">
        {list.map((p) => (
          <li key={p.id} className={`card p-2.5 flex items-center gap-3 ${sel.has(p.id) ? "ring-2 ring-rose" : ""}`}>
            {selecting && <Check p={p} />}
            {selecting ? <button type="button" onClick={() => toggle(p.id)} className="contents"><Thumb p={p} /></button> : <Link href={`/admin/produtos/${p.id}`} className="shrink-0"><Thumb p={p} /></Link>}
            <div className="flex-1 min-w-0 flex flex-col gap-0.5" onClick={selecting ? () => toggle(p.id) : undefined}>
              {selecting ? <b className="font-medium text-wine truncate">{p.name}</b> : <Link href={`/admin/produtos/${p.id}`} className="font-medium text-wine truncate">{p.name}</Link>}
              <span className="text-xs text-muted truncate">{p.code} · {price(p)}{p.category ? ` · ${p.category}` : ""}</span>
              <span className="flex items-center gap-2 text-xs"><Status p={p} /><Stock p={p} /></span>
            </div>
            {!selecting && <Menu p={p} />}
          </li>
        ))}
      </ul>

      {/* Computador: tabela */}
      <div className="hidden md:block card">
        <table className="w-full text-left text-[15px]">
          <thead className="text-sm text-muted border-b border-line">
            <tr>{selecting && <th className="p-3 w-10"><span className="sr-only">Selecionar</span></th>}<th className="p-3">Produto</th><th className="p-3">Código</th><th className="p-3">Categoria</th><th className="p-3">Preço</th><th className="p-3">Estoque</th><th className="p-3">Status</th><th className="p-3 w-14"><span className="sr-only">Ações</span></th></tr>
          </thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.id} className={`border-b border-line last:border-0 ${sel.has(p.id) ? "bg-blush" : "hover:bg-blush/40"}`}>
                {selecting && <td className="p-3"><Check p={p} /></td>}
                <td className="p-3"><Link href={`/admin/produtos/${p.id}`} className="flex items-center gap-3 font-medium text-wine hover:text-rose"><Thumb p={p} />{p.name}</Link></td>
                <td className="p-3 text-sm whitespace-nowrap">{p.code}</td>
                <td className="p-3 text-sm">{p.category ?? "—"}</td>
                <td className="p-3 text-sm whitespace-nowrap">
                  <span className="block">{p.promo_price ? <><s className="text-muted">{brl(p.price)}</s> {brl(p.promo_price)}</> : brl(p.price)} <span className="text-muted text-xs">cartão</span></span>
                  {p.pix_price != null && <span className="block text-rose-dark">{brl(Math.min(Number(p.pix_price), Number(p.promo_price ?? p.price)))} <span className="text-xs">Pix</span></span>}
                </td>
                <td className="p-3 text-sm"><Stock p={p} /></td>
                <td className="p-3 text-sm"><Status p={p} /></td>
                <td className="p-3 text-right">{!selecting && <Menu p={p} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {!list.length && <div className="card p-8 text-center text-muted">Nenhum produto encontrado. Clique em “Novo produto” para cadastrar.</div>}

      {selecting && sel.size > 0 && (
        <div className="fixed bottom-0 left-0 right-0 md:left-60 z-30 bg-white/95 backdrop-blur border-t border-line px-4 py-3 pb-[max(12px,env(safe-area-inset-bottom))] flex gap-3 justify-end">
          <button type="button" className="btn-outline flex-1 md:flex-none" disabled={busy} onClick={() => setActive(chosen, false)}>Ocultar</button>
          <button type="button" className="btn flex-1 md:flex-none bg-red-700 text-white hover:bg-red-800" disabled={busy} onClick={() => setConfirm(chosen)}>Excluir {sel.size}</button>
        </div>
      )}

      {confirm && <ConfirmDelete items={confirm} busy={busy} onCancel={() => setConfirm(null)} onHide={() => setActive(confirm, false)} onDelete={() => remove(confirm)} />}

      {toast && (
        <div role="status" className={`fixed left-1/2 -translate-x-1/2 bottom-24 z-40 rounded-full px-5 py-3 text-sm shadow-lg ${toast.ok ? "bg-wine text-white" : "bg-red-700 text-white"}`}>{toast.text}</div>
      )}
    </>
  );
}

/** Confirmação da DUA (no lugar do aviso do navegador), com a saída "só ocultar". */
export function ConfirmDelete({ items, busy, onCancel, onHide, onDelete }: { items: ListProduct[]; busy: boolean; onCancel: () => void; onHide: () => void; onDelete: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    ref.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onCancel]);
  const one = items.length === 1 ? items[0] : null;
  const anyActive = items.some((p) => p.active);
  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/45" onClick={(e) => e.target === e.currentTarget && onCancel()}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="del-t" aria-describedby="del-d"
        className="bg-white w-full md:max-w-md rounded-t-3xl md:rounded-3xl p-5 pb-[max(20px,env(safe-area-inset-bottom))] flex flex-col gap-3">
        <span className="md:hidden w-10 h-1 rounded-full bg-line self-center" aria-hidden="true" />
        <div className="flex items-center gap-3">
          {one && <span className="w-12 h-14 rounded-lg bg-blush overflow-hidden shrink-0 relative">{one.image && <Image src={one.image} alt="" fill sizes="48px" className="object-cover" />}</span>}
          <div className="min-w-0">
            <h2 id="del-t" className="h-serif text-2xl leading-tight">Excluir {one ? `${one.name}?` : `${items.length} produtos?`}</h2>
            {one && <p className="text-sm text-muted">Código {one.code} · {one.colors} {one.colors === 1 ? "cor" : "cores"} · {one.stock} un. em estoque</p>}
          </div>
        </div>
        {!one && <p className="text-sm text-wine max-h-28 overflow-y-auto">{items.map((p) => p.name).join(" · ")}</p>}
        <p id="del-d" className="text-sm rounded-xl bg-[#fff6e5] border border-[#f2d39a] text-[#6b4a12] px-3 py-2">
          {one ? "A peça sai" : "As peças saem"} da loja e do painel, e as fotos são apagadas. Isso não pode ser desfeito. Os pedidos antigos continuam guardados.
        </p>
        <button type="button" className="btn bg-red-700 text-white hover:bg-red-800" disabled={busy} onClick={onDelete}>{busy ? "Excluindo…" : "Excluir definitivamente"}</button>
        {anyActive && <button type="button" className="btn-outline" disabled={busy} onClick={onHide}>Só ocultar do site</button>}
        <button type="button" ref={ref} className="text-sm text-muted py-2" onClick={onCancel}>Cancelar</button>
      </div>
    </div>
  );
}
