"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";

/** Dados de outro produto que podem ser reaproveitados no passo Detalhes. */
export type DetailSource = {
  id: string; name: string; code: string; category: string | null; image: string | null;
  description: string | null; fabric: string | null; care: string | null; model_info: string | null; collection: string | null;
  weight_g: number | null; length_cm: number | null; width_cm: number | null; height_cm: number | null;
  measures: { size: string; bust: number | null; waist: number | null; hip: number | null; length: number | null; sleeve: number | null }[];
};

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();

/** Textos já usados num campo, do mais usado para o menos usado (empate: o mais recente primeiro). */
export function usedValues(sources: DetailSource[], k: "fabric" | "care" | "model_info" | "collection") {
  const map = new Map<string, { text: string; count: number; order: number }>();
  sources.forEach((s, order) => {
    const t = (s[k] ?? "").trim();
    if (!t) return;
    const key = fold(t);
    const cur = map.get(key);
    if (cur) cur.count++;
    else map.set(key, { text: t, count: 1, order });
  });
  return [...map.values()].sort((a, b) => b.count - a.count || a.order - b.order);
}

/** Campo de texto que, ao receber o foco, mostra os textos já cadastrados em outros produtos. */
export function SuggestInput({ label, value, onChange, options, placeholder }: {
  label: string; value: string; onChange: (v: string) => void; options: { text: string; count: number }[]; placeholder?: string;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [typed, setTyped] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const list = useMemo(() => {
    const q = fold(value);
    // ao clicar, mostra todas; depois de digitar, filtra pelo que foi digitado
    return options.filter((o) => fold(o.text) !== q && (!typed || !q || fold(o.text).includes(q))).slice(0, 8);
  }, [options, value, typed]);
  const show = open && list.length > 0;

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  function pick(t: string) { onChange(t); setOpen(false); setActive(-1); }

  return (
    <div ref={box} className="relative">
      <label htmlFor={id} className="label">{label}</label>
      <input id={id} className="input" value={value} placeholder={placeholder} autoComplete="off"
        role="combobox" aria-expanded={show} aria-controls={`${id}-list`} aria-autocomplete="list"
        aria-activedescendant={show && active >= 0 ? `${id}-${active}` : undefined}
        onFocus={() => { setOpen(true); setTyped(false); }}
        onChange={(e) => { onChange(e.target.value); setOpen(true); setTyped(true); setActive(-1); }}
        onKeyDown={(e) => {
          if (!show) return;
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => (a + 1) % list.length); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => (a <= 0 ? list.length - 1 : a - 1)); }
          else if (e.key === "Enter" && active >= 0) { e.preventDefault(); pick(list[active].text); }
          else if (e.key === "Escape" || e.key === "Tab") setOpen(false);
        }} />
      {show && (
        <ul id={`${id}-list`} role="listbox" aria-label={`${label}: já usados`}
          className="absolute z-20 left-0 right-0 mt-1 max-h-72 overflow-auto rounded-xl border border-line bg-white shadow-[0_8px_24px_rgba(92,26,51,.12)] py-1">
          <li className="px-3 pt-1 pb-1.5 text-xs text-muted" role="presentation">Já usados em outros produtos</li>
          {list.map((o, i) => (
            <li key={o.text} id={`${id}-${i}`} role="option" aria-selected={i === active}
              onPointerDown={(e) => { e.preventDefault(); pick(o.text); }}
              className={`px-3 py-2.5 text-[15px] cursor-pointer flex justify-between gap-3 ${i === active ? "bg-blush" : "hover:bg-blush/60"}`}>
              <span className="min-w-0 break-words">{o.text}</span>
              <span className="text-xs text-muted whitespace-nowrap self-center">{o.count === 1 ? "1 peça" : `${o.count} peças`}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Lista de descrições de outros produtos para usar como ponto de partida. */
export function DescriptionPicks({ sources, current, onPick }: { sources: DetailSource[]; current: string; onPick: (t: string) => void }) {
  const [all, setAll] = useState(false);
  const items = useMemo(() => {
    const seen = new Set<string>([fold(current)]);
    return sources.filter((s) => {
      const t = (s.description ?? "").trim();
      if (!t || seen.has(fold(t))) return false;
      seen.add(fold(t)); return true;
    });
  }, [sources, current]);
  if (!items.length) return null;
  const shown = all ? items : items.slice(0, 3);
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium text-wine">Usar uma descrição que já existe</span>
      {shown.map((s) => (
        <button key={s.id} type="button" onClick={() => onPick(s.description!.trim())}
          className="text-left rounded-xl border border-dashed border-[#ebc9d2] px-3 py-2 hover:bg-blush/50 hover:border-rose">
          <span className="block text-xs font-semibold text-wine">{s.name}</span>
          <span className="block text-sm text-ink line-clamp-2">{s.description}</span>
        </button>
      ))}
      {items.length > 3 && (
        <button type="button" onClick={() => setAll((v) => !v)} className="self-start text-sm text-rose-dark underline">
          {all ? "Mostrar menos" : `Ver todas (${items.length})`}
        </button>
      )}
      <span className="text-xs text-muted">Toque para colocar no campo. Depois é só ajustar o que for diferente.</span>
    </div>
  );
}

export type CopyPart = "description" | "fabric" | "care" | "measures" | "package" | "model_info";
const PARTS: { k: CopyPart; label: string; has: (s: DetailSource) => boolean }[] = [
  { k: "description", label: "Descrição", has: (s) => !!s.description?.trim() },
  { k: "fabric", label: "Tecido", has: (s) => !!s.fabric?.trim() },
  { k: "care", label: "Cuidados", has: (s) => !!s.care?.trim() },
  { k: "measures", label: "Tabela de medidas", has: (s) => s.measures.length > 0 },
  { k: "package", label: "Peso e embalagem", has: (s) => s.weight_g != null || s.length_cm != null || s.width_cm != null || s.height_cm != null },
  { k: "model_info", label: "Info da modelo", has: (s) => !!s.model_info?.trim() },
];

/** "Copiar de outro produto": escolhe a peça, marca o que copiar e aplica no formulário. */
export function CopyFromProduct({ sources, onCopy }: { sources: DetailSource[]; onCopy: (s: DetailSource, parts: CopyPart[]) => string }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<DetailSource | null>(null);
  const [parts, setParts] = useState<Set<CopyPart>>(new Set());
  const [done, setDone] = useState("");

  const list = useMemo(() => {
    const t = fold(q);
    return sources.filter((s) => !t || fold(`${s.name} ${s.code} ${s.category ?? ""}`).includes(t));
  }, [sources, q]);

  if (!sources.length) return null;

  function choose(s: DetailSource) {
    setSel(s); setDone("");
    setParts(new Set(PARTS.filter((p) => p.has(s)).map((p) => p.k)));
  }

  if (!open) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn-outline h-11" onClick={() => { setOpen(true); setDone(""); }}>Copiar de outro produto</button>
        {done ? <p role="status" className="text-sm text-[#1d5b22]">{done}</p>
          : <span className="text-sm text-muted">Mesmo modelo em outra cor? Copie os detalhes de uma vez.</span>}
      </div>
    );
  }

  return (
    <section className="rounded-xl border border-rose/40 bg-white p-4 flex flex-col gap-3" aria-label="Copiar de outro produto">
      <div className="flex items-center justify-between gap-3">
        <strong className="text-wine">Copiar de outro produto</strong>
        <button type="button" className="text-sm text-muted hover:text-wine" onClick={() => setOpen(false)}>Fechar</button>
      </div>
      {sources.length > 5 && (
        <input className="input" placeholder="Buscar por nome ou código" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar produto" />
      )}
      <div className="rounded-xl border border-line max-h-64 overflow-auto" role="radiogroup" aria-label="Produto">
        {list.map((s) => (
          <button key={s.id} type="button" role="radio" aria-checked={sel?.id === s.id} onClick={() => choose(s)}
            className={`w-full flex items-center gap-3 px-3 py-2 text-left border-t border-line first:border-t-0 ${sel?.id === s.id ? "bg-blush" : "hover:bg-blush/50"}`}>
            <span className="w-9 h-11 rounded-md bg-blush overflow-hidden shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {s.image && <img src={s.image} alt="" className="w-full h-full object-cover" />}
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-[15px] text-ink truncate">{s.name}</span>
              <span className="block text-xs text-muted">{s.code}{s.category ? ` · ${s.category}` : ""}</span>
            </span>
            {sel?.id === s.id && <span className="text-wine" aria-hidden>✓</span>}
          </button>
        ))}
        {!list.length && <p className="p-3 text-sm text-muted">Nenhum produto encontrado.</p>}
      </div>
      {sel && (
        <>
          <span className="text-sm font-medium text-wine">O que copiar</span>
          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-x-4 gap-y-2">
            {PARTS.map((p) => {
              const has = p.has(sel);
              return (
                <label key={p.k} className={`flex items-center gap-2 text-[15px] ${has ? "" : "text-muted"}`}>
                  <input type="checkbox" className="w-5 h-5 accent-[#b04f6b]" disabled={!has} checked={parts.has(p.k)}
                    onChange={(e) => setParts((cur) => { const n = new Set(cur); if (e.target.checked) n.add(p.k); else n.delete(p.k); return n; })} />
                  <span>{p.label}{!has && <span className="text-xs"> (vazio)</span>}</span>
                </label>
              );
            })}
          </div>
          <p className="text-xs text-muted">Substitui o que estiver preenchido nesses campos. Nada é salvo até você clicar em salvar.</p>
          <button type="button" className="btn-primary self-start" disabled={!parts.size}
            onClick={() => { const msg = onCopy(sel, [...parts]); setDone(msg); setOpen(false); setSel(null); setQ(""); }}>
            Copiar para este produto
          </button>
        </>
      )}
    </section>
  );
}
