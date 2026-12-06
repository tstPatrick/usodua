"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { makeSku } from "@/lib/format";
import { SIZES } from "@/lib/types";
import type { SavedColor } from "@/lib/admin/savedColors";

type Variant = { id: string; color: string; color_hex: string | null; size: string; stock: number; position: number };
export type StockProduct = { id: string; code: string; name: string; active: boolean; image: string | null; variants: Variant[] };
type Row = { name: string; hex: string; isNew: boolean };

const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
const total = (p: StockProduct) => p.variants.reduce((s, v) => s + v.stock, 0);
const zeros = (p: StockProduct) => p.variants.filter((v) => v.stock <= 0).length;
const qty = (s: string | undefined) => Math.max(0, Math.min(10000, parseInt(s || "0", 10) || 0));

export default function StockEntry({ products, savedColors, initialId }: { products: StockProduct[]; savedColors: SavedColor[]; initialId: string | null }) {
  const [selId, setSelId] = useState<string | null>(products.some((p) => p.id === initialId) ? initialId : null);
  const sel = products.find((p) => p.id === selId) ?? null;

  function choose(id: string | null) {
    setSelId(id);
    try { history.replaceState(null, "", id ? `/admin/estoque?p=${id}` : "/admin/estoque"); } catch {}
    window.scrollTo({ top: 0 });
  }

  return sel
    ? <Editor key={sel.id} p={sel} savedColors={savedColors} onBack={() => choose(null)} />
    : <Picker products={products} onPick={choose} />;
}

function Thumb({ src }: { src: string | null }) {
  return src
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={src} alt="" className="w-11 h-14 rounded-lg object-cover bg-blush shrink-0" />
    : <span className="w-11 h-14 rounded-lg bg-blush shrink-0" aria-hidden />;
}

function Picker({ products, onPick }: { products: StockProduct[]; onPick: (id: string) => void }) {
  const [q, setQ] = useState("");
  const [onlyZero, setOnlyZero] = useState(false);
  const withZero = products.filter((p) => zeros(p) > 0).length;
  const list = products.filter((p) => (!onlyZero || zeros(p) > 0) && (!q.trim() || plain(`${p.name} ${p.code}`).includes(plain(q))));

  return (
    <div className="card p-4 sm:p-5 flex flex-col gap-4">
      <label>
        <span className="label">Qual produto chegou?</span>
        <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nome ou código (ex.: REG-ALCA02)" autoFocus />
      </label>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtro">
        <button type="button" aria-pressed={!onlyZero} onClick={() => setOnlyZero(false)}
          className={`h-9 px-4 rounded-full border text-sm ${!onlyZero ? "bg-wine text-white border-wine" : "bg-white text-wine border-[#ebc9d2]"}`}>Todos ({products.length})</button>
        <button type="button" aria-pressed={onlyZero} onClick={() => setOnlyZero(true)}
          className={`h-9 px-4 rounded-full border text-sm ${onlyZero ? "bg-wine text-white border-wine" : "bg-white text-wine border-[#ebc9d2]"}`}>Com tamanho zerado ({withZero})</button>
      </div>
      {list.length === 0 ? (
        <p className="text-muted text-sm py-6 text-center">{products.length ? "Nenhum produto encontrado." : "Nenhum produto cadastrado ainda."}</p>
      ) : (
        <ul className="flex flex-col">
          {list.map((p) => {
            const z = zeros(p), t = total(p);
            return (
              <li key={p.id} className="border-b border-line last:border-0">
                <button type="button" onClick={() => onPick(p.id)} className="w-full text-left flex items-center gap-3 py-2.5 px-1 hover:bg-blush/40 rounded-lg">
                  <Thumb src={p.image} />
                  <span className="flex-1 min-w-0">
                    <b className="text-wine block truncate">{p.name}</b>
                    <span className="text-sm text-muted">{p.code} · {t} {t === 1 ? "peça" : "peças"}{p.active ? "" : " · rascunho"}</span>
                  </span>
                  {p.variants.length === 0 ? (
                    <span className="text-xs rounded-full px-2.5 py-1 bg-blush text-wine whitespace-nowrap">Sem cores</span>
                  ) : z > 0 ? (
                    <span className="text-xs rounded-full px-2.5 py-1 bg-[#fde2e1] text-[#b3261e] whitespace-nowrap">{z} zerado{z === 1 ? "" : "s"}</span>
                  ) : null}
                  <span className="text-rose-dark text-lg" aria-hidden>›</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Editor({ p, savedColors, onBack }: { p: StockProduct; savedColors: SavedColor[]; onBack: () => void }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const sizes = useMemo(() => {
    const s = new Set(p.variants.map((v) => v.size));
    return SIZES.filter((x) => s.has(x)).concat([...s].filter((x) => !SIZES.includes(x)));
  }, [p]);
  const baseRows = useMemo(() => {
    const m = new Map<string, Row>();
    p.variants.forEach((v) => { if (!m.has(v.color)) m.set(v.color, { name: v.color, hex: v.color_hex ?? "#f4eee6", isNew: false }); });
    return [...m.values()];
  }, [p]);
  const [extra, setExtra] = useState<Row[]>([]);
  const rows = [...baseRows, ...extra];
  const [add, setAdd] = useState<Record<string, string>>({});
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const have = (color: string, size: string) => p.variants.find((v) => v.color === color && v.size === size);
  const k = (c: string, s: string) => `${c}|${s}`;
  const arriving = rows.reduce((t, r) => t + sizes.reduce((u, s) => u + qty(add[k(r.name, s)]), 0), 0);
  const now = total(p);
  const available = savedColors.filter((c) => !rows.some((r) => plain(r.name) === plain(c.name)));

  async function save() {
    setSaving(true); setMsg(null);
    const items = rows.flatMap((r, ri) => sizes.map((s, si) => ({ r, ri, s, si, n: qty(add[k(r.name, s)]) })))
      .filter((x) => x.n > 0)
      .map(({ r, ri, s, si, n }) => ({ color: r.name, color_hex: r.hex, size: s, qty: n, sku: makeSku(p.code, r.name, s), position: ri * 100 + si }));
    const { data, error } = await supabase.rpc("add_stock", { p_product: p.id, p_items: items });
    setSaving(false);
    if (error) {
      return setMsg({ ok: false, text: error.code === "23505" ? "Já existe uma variação com esse código (SKU) em outro produto. Ajuste a cor pela tela do produto." : `Não foi possível salvar: ${error.message}` });
    }
    const n = Number(data ?? arriving);
    setMsg({ ok: true, text: `✓ ${n} ${n === 1 ? "peça somada" : "peças somadas"} ao estoque de ${p.name}.` });
    setAdd({}); setExtra([]); setPicking(false);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      <button type="button" onClick={onBack} className="self-start text-sm text-rose-dark hover:underline">← Escolher outro produto</button>
      <div className="card p-4 sm:p-5 flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <Thumb src={p.image} />
          <div className="flex-1 min-w-0">
            <h2 className="font-semibold text-wine text-lg leading-tight">{p.name}</h2>
            <p className="text-sm text-muted">{p.code} · {now} {now === 1 ? "peça" : "peças"} em estoque hoje</p>
          </div>
          <Link href={`/admin/produtos/${p.id}`} className="text-sm text-rose-dark hover:underline whitespace-nowrap">Editar produto</Link>
        </div>

        {msg && <p role="status" className={`rounded-xl px-3 py-2 text-sm ${msg.ok ? "bg-[#e5f4e4] text-[#1d5b22]" : "bg-[#fde2e1] text-[#b3261e]"}`}>{msg.text}</p>}

        {sizes.length === 0 ? (
          <p className="text-muted text-sm">Este produto ainda não tem cores e tamanhos. Cadastre pela tela <Link href={`/admin/produtos/${p.id}`} className="underline">Editar produto</Link>.</p>
        ) : (
          <>
            <div className="flex flex-col">
              {rows.map((r) => (
                <div key={r.name} className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 py-3 border-b border-line last:border-0">
                  <div className="sm:w-48 shrink-0 flex items-center gap-2 font-medium text-wine">
                    <span className="w-5 h-5 shrink-0 rounded-full ring-1 ring-inset ring-black/15" style={{ background: r.hex }} aria-hidden />
                    <span className="truncate">{r.name}</span>
                    {r.isNew && <button type="button" className="text-muted hover:text-red-700 text-lg leading-none" aria-label={`Tirar ${r.name}`}
                      onClick={() => { setExtra((x) => x.filter((e) => e.name !== r.name)); setAdd((a) => Object.fromEntries(Object.entries(a).filter(([key]) => !key.startsWith(`${r.name}|`)))); }}>×</button>}
                  </div>
                  <div className="flex-1 grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.min(sizes.length, 4)}, minmax(0, 1fr))` }}>
                    {sizes.map((s) => {
                      const v = have(r.name, s);
                      const n = qty(add[k(r.name, s)]);
                      const cur = v?.stock ?? 0;
                      return (
                        <label key={s} className="flex flex-col items-center gap-1 min-w-0">
                          <span className="text-xs whitespace-nowrap">
                            <b className="text-wine">{s}</b>{" "}
                            <span className={v ? (cur > 0 ? "text-muted" : "text-[#b3261e] font-semibold") : "text-muted"}>{v ? `tem ${cur}` : "novo"}</span>
                          </span>
                          <input className="input w-full max-w-20 h-11 text-center px-1" inputMode="numeric" placeholder="+0" aria-label={`Chegaram de ${r.name} ${s}`}
                            value={add[k(r.name, s)] ?? ""} onChange={(e) => setAdd((a) => ({ ...a, [k(r.name, s)]: e.target.value.replace(/\D/g, "").slice(0, 4) }))} />
                          <span className="text-xs font-semibold text-[#1d5b22] min-h-4 whitespace-nowrap">{n ? `fica ${cur + n}` : ""}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {available.length > 0 && (picking ? (
              <div className="rounded-xl border border-dashed border-rose-light p-3 flex flex-col gap-2">
                <span className="text-sm text-muted">Chegou uma cor que este produto ainda não tem? Toque nela:</span>
                <div className="flex flex-wrap gap-2">
                  {available.map((c) => (
                    <button key={c.name} type="button" onClick={() => { setExtra((x) => [...x, { name: c.name, hex: c.hex, isNew: true }]); setPicking(false); }}
                      className="inline-flex items-center gap-2 h-9 pl-1.5 pr-3 rounded-full border border-[#ebc9d2] bg-white text-sm text-wine hover:border-rose">
                      <span className="w-5 h-5 rounded-full ring-1 ring-inset ring-black/15" style={{ background: c.hex }} aria-hidden />{c.name}
                    </button>
                  ))}
                </div>
                <span className="text-xs text-muted">Cor que nunca usou? Cadastre pela tela Editar produto, para ela ganhar fotos.</span>
              </div>
            ) : (
              <button type="button" className="self-start text-sm font-semibold text-rose-dark hover:underline" onClick={() => setPicking(true)}>+ Adicionar cor</button>
            ))}

            <div className="rounded-xl bg-[#e5f4e4] text-[#1d5b22] px-3 py-2.5 flex flex-wrap items-center justify-between gap-3">
              <span>{arriving ? `Chegaram ${arriving} ${arriving === 1 ? "peça" : "peças"} · estoque vai de ${now} para ${now + arriving}` : "Digite quantas peças chegaram em cada tamanho."}</span>
              <button type="button" className="btn-primary h-11" onClick={save} disabled={saving || arriving === 0}>{saving ? "Salvando…" : "Salvar entrada"}</button>
            </div>
            <p className="text-xs text-muted -mt-2">O site soma, não troca: se tinha 1 e chegaram 3, fica 4. Para corrigir um número errado, use Editar produto.</p>
          </>
        )}
      </div>
    </div>
  );
}
