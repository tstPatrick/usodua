"use client";
import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useCart } from "./CartProvider";
import ShippingCalc from "./ShippingCalc";
import { BagIcon, SwapIcon } from "./Icons";
import { Stars } from "./Stars";
import { avgLabel } from "@/lib/reviews";
import { brl, finalPrice, pixPrice } from "@/lib/format";
import { BADGES, type ProductFull } from "@/lib/types";

export default function ProductBuy({ p, pixDiscount, installments, exchangeDeadline, rating }: { p: ProductFull; pixDiscount: number; installments: number; exchangeDeadline?: string; rating?: { avg: number; count: number } | null }) {
  const cart = useCart();
  const variants = useMemo(() => [...p.product_variants].sort((a, b) => a.position - b.position), [p]);
  const colors = useMemo(() => {
    const m = new Map<string, string>();
    variants.forEach((v) => { if (!m.has(v.color)) m.set(v.color, v.color_hex ?? "#eee"); });
    return [...m.entries()].map(([name, hex]) => ({ name, hex, available: variants.some((v) => v.color === name && v.stock > 0) }));
  }, [variants]);
  const [color, setColor] = useState(colors.find((c) => c.available)?.name ?? colors[0]?.name);
  const [size, setSize] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const [err, setErr] = useState("");
  const [imgIdx, setImgIdx] = useState(0);

  const sizes = variants.filter((v) => v.color === color);
  const variant = sizes.find((v) => v.size === size);
  const imgs = useMemo(() => {
    const all = [...p.product_images].sort((a, b) => a.position - b.position);
    const own = all.filter((i) => i.color === color);
    const general = all.filter((i) => !i.color);
    const list = [...own, ...general];
    return list.length ? list : all;
  }, [p, color]);
  const img = imgs[Math.min(imgIdx, imgs.length - 1)];
  const price = finalPrice(p);
  const pix = pixPrice(p, pixDiscount);
  const pixPct = price > 0 ? Math.round((1 - pix / price) * 100) : 0;

  function add() {
    setErr("");
    if (!variant) return setErr("Escolha o tamanho.");
    if (variant.stock < 1) return setErr("Este tamanho está esgotado.");
    cart.add({
      variant_id: variant.id, product_id: p.id, slug: p.slug, name: p.name, color: variant.color, size: variant.size,
      price, pix_price: pix, image: imgs[0]?.url ?? null, quantity: qty, max: variant.stock,
    });
    setAdded(true);
  }

  return (
    <div className="grid md:grid-cols-2 gap-6 lg:gap-12">
      <div className="flex flex-col gap-3">
        <div className="relative aspect-[4/5] rounded-[24px] overflow-hidden bg-blush">
          {img && <Image src={img.url} alt={`${p.name} — ${color}`} fill priority quality={90} sizes="(max-width: 768px) 100vw, 50vw" className="object-cover" />}
          {p.badge && <span className="absolute top-4 left-4 bg-white text-rose-dark text-xs font-semibold tracking-wider px-3 py-1.5 rounded-full uppercase">{BADGES[p.badge]}</span>}
        </div>
        {imgs.length > 1 && (
          <div className="flex gap-2 relative overflow-x-auto">
            {imgs.map((i, idx) => (
              <button key={i.id} onClick={() => setImgIdx(idx)} aria-label={`Foto ${idx + 1}`} aria-current={idx === imgIdx}
                className={`relative w-20 h-24 shrink-0 rounded-xl overflow-hidden ${idx === imgIdx ? "ring-2 ring-rose" : "opacity-80"}`}>
                <Image src={i.url} alt="" fill sizes="80px" className="object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-5">
        <div>
          {p.categories && <Link href={`/categoria/${p.categories.slug}`} className="text-xs font-semibold tracking-[0.18em] text-rose-dark uppercase">{p.categories.name}</Link>}
          <h1 className="h-serif text-4xl sm:text-5xl leading-tight mt-1">{p.name}</h1>
          {rating && (
            <a href="#avaliacoes" className="inline-flex items-center gap-2 mt-2 text-sm text-muted hover:text-rose">
              <Stars value={rating.avg} /> <b className="font-semibold text-wine">{avgLabel(rating.avg)}</b> · {rating.count} {rating.count === 1 ? "avaliação" : "avaliações"}
            </a>
          )}
        </div>
        <div>
          <div className="flex items-baseline gap-3 flex-wrap">
            <span className="text-3xl font-semibold text-wine">{brl(pix)}</span>
            <span className="text-sm text-muted">no Pix{pixPct > 0 ? ` (${pixPct}% off)` : ""}</span>
          </div>
          <p className="text-sm text-muted mt-1">
            {p.promo_price ? <s className="mr-2">{brl(p.price)}</s> : null}
            {brl(price)} em até {installments}x de {brl(price / installments)} sem juros
          </p>
        </div>

        <fieldset>
          <legend className="text-sm text-muted mb-2">Cor: <strong className="text-wine">{color}</strong></legend>
          <div className="flex gap-3 flex-wrap">
            {colors.map((c) => (
              <button key={c.name} onClick={() => { setColor(c.name); setSize(null); setImgIdx(0); setAdded(false); }}
                aria-label={`${c.name}${c.available ? "" : " (esgotada)"}`} aria-pressed={c.name === color}
                className={`w-11 h-11 rounded-full ring-1 ring-inset ring-black/15 ${c.name === color ? "outline outline-2 outline-offset-[3px] outline-rose" : ""} ${c.available ? "" : "opacity-40"}`}
                style={{ background: c.hex }} />
            ))}
          </div>
        </fieldset>

        <fieldset>
          <div className="flex justify-between items-baseline mb-2">
            <legend className="text-sm text-muted">Tamanho: <strong className="text-wine">{size ?? "escolha"}</strong></legend>
            {p.size_measures?.length ? <a href="#medidas" className="text-sm font-medium text-rose-dark hover:underline">Guia de medidas</a> : null}
          </div>
          <div className="flex gap-2 flex-wrap">
            {sizes.map((v) => (
              <button key={v.id} onClick={() => { setSize(v.size); setQty(1); setAdded(false); setErr(""); }} disabled={v.stock < 1}
                aria-pressed={v.size === size}
                className={`h-12 min-w-14 px-4 rounded-xl border text-[15px] font-medium disabled:line-through disabled:opacity-40 ${v.size === size ? "bg-wine text-white border-wine" : "bg-white text-wine border-[#ebc9d2] hover:border-rose"}`}>
                {v.size}
              </button>
            ))}
          </div>
          {variant && variant.stock <= 3 && <p className="text-sm text-rose-dark mt-2">Últimas {variant.stock} peças neste tamanho!</p>}
        </fieldset>

        <div className="flex gap-3 items-center">
          <div className="flex items-center border border-[#ebc9d2] rounded-full h-12 bg-white">
            <button aria-label="Diminuir quantidade" onClick={() => setQty((q) => Math.max(1, q - 1))} className="w-11 h-12 text-rose-dark text-xl">−</button>
            <span aria-live="polite" className="w-6 text-center font-medium">{qty}</span>
            <button aria-label="Aumentar quantidade" onClick={() => setQty((q) => Math.min(variant?.stock ?? 10, q + 1))} className="w-11 h-12 text-rose-dark text-xl">+</button>
          </div>
          <button onClick={add} className="btn-primary flex-1 h-12 text-base"><BagIcon className="w-5 h-5" /> Adicionar à sacola</button>
        </div>
        <p className="flex items-center gap-2 text-sm text-muted -mt-2">
          <SwapIcon className="w-4 h-4 text-rose shrink-0" />
          <span>Troca fácil em até {exchangeDeadline || "7 dias úteis"} · <Link href="/trocas" className="text-rose-dark underline hover:text-rose">ver política</Link></span>
        </p>
        {err && <p role="alert" className="text-sm text-red-700 -mt-2">{err}</p>}
        {added && (
          <div role="status" className="rounded-2xl bg-[#e5f4e4] text-[#1d5b22] p-4 flex flex-wrap items-center justify-between gap-3 -mt-1">
            <span>Adicionado à sacola!</span>
            <Link href="/sacola" className="font-semibold underline">Ver sacola e finalizar →</Link>
          </div>
        )}

        <ShippingCalc items={variant ? [{ variant_id: variant.id, quantity: qty }] : []} subtotal={price * qty} />

        <div className="flex flex-col gap-4 text-[15px] leading-relaxed border-t border-line pt-5">
          {p.description && <p className="whitespace-pre-line">{p.description}</p>}
          {p.model_info && <p className="text-muted">{p.model_info}</p>}
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            {p.fabric && <><dt className="text-muted">Composição</dt><dd>{p.fabric}</dd></>}
            {p.care && <><dt className="text-muted">Cuidados</dt><dd>{p.care}</dd></>}
            {p.collection && <><dt className="text-muted">Coleção</dt><dd>{p.collection}</dd></>}
          </dl>
        </div>

        {p.size_measures && p.size_measures.length > 0 && (
          <section id="medidas" className="scroll-mt-24">
            <h2 className="font-semibold text-wine mb-2">Tabela de medidas (cm)</h2>
            <div className="relative overflow-x-auto rounded-xl border border-line">
              <table className="w-full text-sm text-center">
                <thead className="bg-blush text-wine"><tr><th className="p-2 text-left">Tam.</th><th className="p-2">Busto</th><th className="p-2">Cintura</th><th className="p-2">Quadril</th><th className="p-2">Compr.</th><th className="p-2">Manga</th></tr></thead>
                <tbody>
                  {[...p.size_measures].sort((a, b) => a.position - b.position).map((m) => (
                    <tr key={m.size} className="border-t border-line">
                      <td className="p-2 text-left font-semibold text-wine">{m.size}</td>
                      <td className="p-2">{m.bust ?? "—"}</td><td className="p-2">{m.waist ?? "—"}</td><td className="p-2">{m.hip ?? "—"}</td><td className="p-2">{m.length ?? "—"}</td><td className="p-2">{m.sleeve ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
