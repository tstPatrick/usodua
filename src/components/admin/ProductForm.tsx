"use client";
import ColorPicker from "./ColorPicker";
import { mergeSuggestions, useDetectedColors, type ColorSuggestion } from "./useDetectedColors";
import { PART_LABEL, PART_SHORT, partFromCategory, type GarmentPart } from "@/lib/colorDetect";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { brl, makeSku, slugify } from "@/lib/format";
import { resizeImage } from "@/lib/image";
import { BADGES, SIZES, type Badge, type Category, type ProductFull } from "@/lib/types";

type ColorRow = { key: string; name: string; hex: string };
type Img = { key: string; id?: string; url: string; path?: string; colorKey: string | null; file?: File };
type MeasureRow = { bust: string; waist: string; hip: string; length: string; sleeve: string };

const uid = () => Math.random().toString(36).slice(2, 10);
const num = (s: string) => (s.trim() === "" ? null : Number(s.replace(",", ".")));
const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));

export default function ProductForm({
  product, categories, pixDiscount,
}: { product?: ProductFull; categories: Category[]; pixDiscount: number }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  // ---------- estado inicial a partir do produto ----------
  const initialColors: ColorRow[] = useMemo(() => {
    const seen = new Map<string, ColorRow>();
    [...(product?.product_variants ?? [])].sort((a, b) => a.position - b.position).forEach((v) => {
      if (!seen.has(v.color)) seen.set(v.color, { key: uid(), name: v.color, hex: v.color_hex ?? "#f4eee6" });
    });
    return [...seen.values()];
  }, [product]);

  const [info, setInfo] = useState({
    code: product?.code ?? "", name: product?.name ?? "", category_id: product?.category_id ?? "",
    collection: product?.collection ?? "", description: product?.description ?? "", fabric: product?.fabric ?? "",
    care: product?.care ?? "", price: str(product?.price), promo_price: str(product?.promo_price),
    badge: (product?.badge ?? "") as Badge | "", weight_g: str(product?.weight_g), length_cm: str(product?.length_cm),
    width_cm: str(product?.width_cm), height_cm: str(product?.height_cm), model_info: product?.model_info ?? "",
    featured: product?.featured ?? false, active: product?.active ?? true,
  });
  const set = (k: keyof typeof info, v: string | boolean) => setInfo((s) => ({ ...s, [k]: v }));

  const [colors, setColors] = useState<ColorRow[]>(initialColors);
  const [sizes, setSizes] = useState<string[]>(() => {
    const s = new Set((product?.product_variants ?? []).map((v) => v.size));
    return SIZES.filter((x) => s.has(x)).concat([...s].filter((x) => !SIZES.includes(x)));
  });
  const [stock, setStock] = useState<Record<string, string>>(() => {
    const m: Record<string, string> = {};
    product?.product_variants.forEach((v) => {
      const c = initialColors.find((c) => c.name === v.color);
      if (c) m[`${c.key}|${v.size}`] = String(v.stock);
    });
    return m;
  });
  const [measures, setMeasures] = useState<Record<string, MeasureRow>>(() => {
    const m: Record<string, MeasureRow> = {};
    product?.size_measures?.forEach((r) => {
      m[r.size] = { bust: str(r.bust), waist: str(r.waist), hip: str(r.hip), length: str(r.length), sleeve: str(r.sleeve) };
    });
    return m;
  });
  const [images, setImages] = useState<Img[]>(() =>
    [...(product?.product_images ?? [])].sort((a, b) => a.position - b.position).map((i) => ({
      key: uid(), id: i.id, url: i.url, path: i.path,
      colorKey: initialColors.find((c) => c.name === i.color)?.key ?? null,
    })),
  );
  const [removed, setRemoved] = useState<{ id: string; path: string }[]>([]);
  const [newColor, setNewColor] = useState({ name: "", hex: "#f2a7be" });
  const [customSize, setCustomSize] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // ---------- cores detectadas nas fotos ----------
  // parte do corpo da peça à venda: vem da categoria (ou do nome); a pessoa pode trocar
  const categoryName = categories.find((c) => c.id === info.category_id)?.name ?? "";
  const autoPart = partFromCategory(categoryName, info.name);
  const [partChoice, setPartChoice] = useState<GarmentPart | null>(null);
  const part = partChoice ?? autoPart;
  const { found: detected, pending: detecting } = useDetectedColors(images.map((i) => i.url), part);
  const notAdded = (c: { name: string }) => !colors.some((x) => x.name.trim().toLowerCase() === c.name.toLowerCase());
  const colorSuggestions = mergeSuggestions(images.map((i) => detected[i.url]?.main ?? [])).filter(notAdded).slice(0, 4);
  const otherSuggestions = mergeSuggestions(images.map((i) => detected[i.url]?.others ?? []))
    .filter((c) => notAdded(c) && !colorSuggestions.some((m) => m.name === c.name)).slice(0, 3);
  function addSuggested(c: ColorSuggestion) {
    if (colors.some((x) => x.name.trim().toLowerCase() === c.name.toLowerCase())) return;
    setColors((cs) => [...cs, { key: uid(), name: c.name, hex: c.hex }]);
    setMsg(null);
  }

  const price = num(info.price) ?? 0;
  const promo = num(info.promo_price);
  const finalP = promo ?? price;
  const sku = (c: ColorRow, s: string) => makeSku(info.code || "COD", c.name, s);

  // ---------- cores e tamanhos ----------
  function addColor() {
    const name = newColor.name.trim();
    if (!name) return;
    if (colors.some((c) => c.name.toLowerCase() === name.toLowerCase())) return setMsg({ type: "err", text: "Essa cor já foi adicionada." });
    setColors((cs) => [...cs, { key: uid(), name, hex: newColor.hex }]);
    setNewColor({ name: "", hex: "#f2a7be" });
  }
  function removeColor(key: string) {
    if (!confirm("Remover esta cor? As fotos dessa cor também serão removidas ao salvar.")) return;
    setColors((cs) => cs.filter((c) => c.key !== key));
    setImages((imgs) => {
      imgs.filter((i) => i.colorKey === key && i.id).forEach((i) => setRemoved((r) => [...r, { id: i.id!, path: i.path! }]));
      return imgs.filter((i) => i.colorKey !== key);
    });
  }
  function toggleSize(s: string) {
    setSizes((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s].sort((a, b) => {
      const ia = SIZES.indexOf(a), ib = SIZES.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    })));
  }

  // ---------- fotos ----------
  function addFiles(colorKey: string | null, files: FileList | null) {
    if (!files) return;
    const list = [...files].filter((f) => f.type.startsWith("image/"));
    setImages((imgs) => [...imgs, ...list.map((f) => ({ key: uid(), url: URL.createObjectURL(f), colorKey, file: f }))]);
  }
  function moveImage(key: string, dir: -1 | 1) {
    setImages((imgs) => {
      const img = imgs.find((i) => i.key === key)!;
      const group = imgs.filter((i) => i.colorKey === img.colorKey);
      const idx = group.indexOf(img);
      const swap = group[idx + dir];
      if (!swap) return imgs;
      const a = imgs.indexOf(img), b = imgs.indexOf(swap);
      const copy = [...imgs];
      [copy[a], copy[b]] = [copy[b], copy[a]];
      return copy;
    });
  }
  function removeImage(key: string) {
    setImages((imgs) => {
      const img = imgs.find((i) => i.key === key);
      if (img?.id && img.path) setRemoved((r) => [...r, { id: img.id!, path: img.path! }]);
      return imgs.filter((i) => i.key !== key);
    });
  }

  // ---------- salvar ----------
  async function save() {
    setMsg(null);
    const code = info.code.trim().toUpperCase();
    if (!code || !info.name.trim()) return setMsg({ type: "err", text: "Preencha o código e o nome do produto." });
    if (!(price > 0)) return setMsg({ type: "err", text: "Informe o preço." });
    if (promo !== null && promo >= price) return setMsg({ type: "err", text: "O preço promocional deve ser menor que o preço normal." });
    if (!colors.length || !sizes.length) return setMsg({ type: "err", text: "Adicione pelo menos uma cor e um tamanho." });

    setSaving(true);
    try {
      const payload = {
        code, name: info.name.trim(), category_id: info.category_id || null, collection: info.collection || null,
        description: info.description || null, fabric: info.fabric || null, care: info.care || null,
        price, promo_price: promo, badge: info.badge || null, weight_g: num(info.weight_g),
        length_cm: num(info.length_cm), width_cm: num(info.width_cm), height_cm: num(info.height_cm),
        model_info: info.model_info || null, featured: info.featured, active: info.active,
      };
      let id = product?.id;
      if (id) {
        const { error } = await supabase.from("products").update(payload).eq("id", id);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from("products")
          .insert({ ...payload, slug: `${slugify(info.name)}-${slugify(code)}` }).select("id").single();
        if (error) throw error;
        id = data.id as string;
      }

      // variações (cor × tamanho)
      const existing = product?.product_variants ?? [];
      const wanted = colors.flatMap((c, ci) => sizes.map((s, si) => ({
        color: c.name, color_hex: c.hex, size: s, stock: Math.max(0, parseInt(stock[`${c.key}|${s}`] || "0", 10) || 0),
        sku: sku({ ...c, name: c.name }, s), position: ci * 100 + si,
      })));
      const toDelete = existing.filter((v) => !wanted.some((w) => w.color === v.color && w.size === v.size));
      if (toDelete.length) {
        const { error } = await supabase.from("product_variants").delete().in("id", toDelete.map((v) => v.id));
        if (error) throw error;
      }
      // libera SKUs que vão mudar, evitando conflito de código único
      for (const w of wanted) {
        const ex = existing.find((v) => v.color === w.color && v.size === w.size);
        if (ex && ex.sku !== w.sku) await supabase.from("product_variants").update({ sku: `${ex.id}` }).eq("id", ex.id);
      }
      for (const w of wanted) {
        const ex = existing.find((v) => v.color === w.color && v.size === w.size);
        const { error } = ex
          ? await supabase.from("product_variants").update(w).eq("id", ex.id)
          : await supabase.from("product_variants").insert({ ...w, product_id: id });
        if (error) throw new Error(error.code === "23505" ? `O código (SKU) ${w.sku} já existe em outro produto. Use outro código de produto.` : error.message);
      }

      // tabela de medidas
      await supabase.from("size_measures").delete().eq("product_id", id);
      const mrows = sizes.map((s, i) => ({ s, i, m: measures[s] })).filter(({ m }) => m && Object.values(m).some((v) => v.trim()))
        .map(({ s, i, m }) => ({ product_id: id, size: s, position: i, bust: num(m.bust), waist: num(m.waist), hip: num(m.hip), length: num(m.length), sleeve: num(m.sleeve) }));
      if (mrows.length) {
        const { error } = await supabase.from("size_measures").insert(mrows);
        if (error) throw error;
      }

      // fotos: remove as excluídas, envia as novas, salva a ordem
      if (removed.length) {
        await supabase.storage.from("produtos").remove(removed.map((r) => r.path));
        await supabase.from("product_images").delete().in("id", removed.map((r) => r.id));
      }
      const groups = [null, ...colors.map((c) => c.key)];
      for (const g of groups) {
        const list = images.filter((i) => i.colorKey === g);
        for (let pos = 0; pos < list.length; pos++) {
          const img = list[pos];
          const colorName = colors.find((c) => c.key === g)?.name ?? null;
          if (img.file) {
            const blob = await resizeImage(img.file);
            const path = `${id}/${Date.now()}-${uid()}.webp`;
            const up = await supabase.storage.from("produtos").upload(path, blob, { contentType: "image/webp", cacheControl: "31536000" });
            if (up.error) throw up.error;
            const url = supabase.storage.from("produtos").getPublicUrl(path).data.publicUrl;
            const { error } = await supabase.from("product_images").insert({ product_id: id, color: colorName, path, url, position: pos });
            if (error) throw error;
          } else if (img.id) {
            await supabase.from("product_images").update({ color: colorName, position: pos }).eq("id", img.id);
          }
        }
      }

      setMsg({ type: "ok", text: "Produto salvo!" });
      if (!product) router.replace(`/admin/produtos/${id}?salvo=1`);
      else router.refresh();
    } catch (e) {
      const err = e as { message?: string; code?: string };
      setMsg({ type: "err", text: err.code === "23505" ? "Já existe um produto com esse código." : `Não foi possível salvar: ${err.message}` });
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!product || !confirm(`Excluir "${product.name}" definitivamente? Pedidos antigos continuam guardados.`)) return;
    setSaving(true);
    const paths = (product.product_images ?? []).map((i) => i.path);
    if (paths.length) await supabase.storage.from("produtos").remove(paths);
    const { error } = await supabase.from("products").delete().eq("id", product.id);
    setSaving(false);
    if (error) return setMsg({ type: "err", text: error.message });
    router.replace("/admin/produtos");
    router.refresh();
  }

  const totalStock = colors.reduce((s, c) => s + sizes.reduce((t, z) => t + (parseInt(stock[`${c.key}|${z}`] || "0", 10) || 0), 0), 0);

  // ---------- tela ----------
  return (
    <div className="flex flex-col gap-6 max-w-5xl pb-28">
      <Section title="1. Informações do produto">
        <div className="grid sm:grid-cols-[180px_1fr] gap-4">
          <Field label="Código do produto" hint="Ex.: REG-QUAD. Sem acento e sem espaço.">
            <input className="input uppercase" value={info.code} onChange={(e) => set("code", e.target.value.toUpperCase().replace(/\s/g, "-"))} required />
          </Field>
          <Field label="Nome do produto">
            <input className="input" value={info.name} onChange={(e) => set("name", e.target.value)} placeholder="Regata Alça Fina Decote Quadrado" required />
          </Field>
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Categoria">
            <select className="input" value={info.category_id} onChange={(e) => set("category_id", e.target.value)}>
              <option value="">Sem categoria</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <div role="group" aria-labelledby="part-label">
            <span id="part-label" className="label">Qual peça está à venda nas fotos?</span>
            <div className="flex flex-wrap gap-2">
              {(["top", "bottom", "full"] as GarmentPart[]).map((pt) => (
                <button key={pt} type="button" aria-pressed={part === pt} onClick={() => setPartChoice(pt === autoPart ? null : pt)}
                  className={`h-11 px-4 rounded-full border text-[15px] ${part === pt ? "bg-wine text-white border-wine" : "bg-white text-wine border-[#ebc9d2]"}`}>
                  {PART_LABEL[pt]}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted mt-1">
              {partChoice ? "Escolhido por você." : categoryName ? `Marcado pela categoria “${categoryName}”.` : "Marcado pelo nome do produto."} Serve só para achar a cor da peça nas fotos, sem pegar o resto do look.
            </p>
          </div>
          <Field label="Coleção (opcional)">
            <input className="input" value={info.collection} onChange={(e) => set("collection", e.target.value)} placeholder="Verão 2027" />
          </Field>
        </div>
        <Field label="Descrição" hint="2 a 3 linhas sobre a peça e como usar.">
          <textarea className="input h-28 py-3" value={info.description} onChange={(e) => set("description", e.target.value)} />
        </Field>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Tecido / composição"><input className="input" value={info.fabric} onChange={(e) => set("fabric", e.target.value)} placeholder="95% poliamida, 5% elastano" /></Field>
          <Field label="Cuidados de lavagem"><input className="input" value={info.care} onChange={(e) => set("care", e.target.value)} placeholder="Lavar à mão em água fria" /></Field>
        </div>
      </Section>

      <Section title="2. Preço">
        <div className="grid sm:grid-cols-3 gap-4">
          <Field label="Preço (R$)"><input className="input" inputMode="decimal" value={info.price} onChange={(e) => set("price", e.target.value)} placeholder="52,00" /></Field>
          <Field label="Preço promocional (R$)" hint="Opcional. Deixe vazio se não estiver em promoção."><input className="input" inputMode="decimal" value={info.promo_price} onChange={(e) => set("promo_price", e.target.value)} /></Field>
          <Field label="Selo na vitrine">
            <select className="input" value={info.badge} onChange={(e) => set("badge", e.target.value)}>
              <option value="">Nenhum</option>
              {Object.entries(BADGES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
        </div>
        {finalP > 0 && (
          <p className="text-sm text-muted">
            Na loja: <strong className="text-wine">{brl(finalP * (1 - pixDiscount))}</strong> no Pix · ou {brl(finalP)} em até 6x de {brl(finalP / 6)}
          </p>
        )}
      </Section>

      <Section title="3. Cores, tamanhos e estoque" subtitle={`${totalStock} peças em estoque`}>
        <div>
          <span className="label">Tamanhos disponíveis</span>
          <div className="flex flex-wrap gap-2">
            {[...SIZES, ...sizes.filter((s) => !SIZES.includes(s))].map((s) => (
              <button type="button" key={s} onClick={() => toggleSize(s)} aria-pressed={sizes.includes(s)}
                className={`h-11 min-w-12 px-4 rounded-xl border text-[15px] font-medium ${sizes.includes(s) ? "bg-wine text-white border-wine" : "bg-white text-wine border-[#ebc9d2]"}`}>
                {s}
              </button>
            ))}
            <div className="flex gap-1">
              <label htmlFor="custom-size" className="sr-only">Outro tamanho</label>
              <input id="custom-size" className="input w-28" placeholder="Outro (ex.: 36)" value={customSize} onChange={(e) => setCustomSize(e.target.value.toUpperCase())} />
              <button type="button" className="btn-outline h-11 px-4" onClick={() => { const s = customSize.trim(); if (s && !sizes.includes(s)) setSizes((x) => [...x, s]); setCustomSize(""); }}>+</button>
            </div>
          </div>
        </div>

        <div>
          <span className="label">Cores</span>
          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label htmlFor="color-name" className="text-xs text-muted">Nome da cor</label>
              <input id="color-name" className="input w-48" value={newColor.name} placeholder="Off White"
                onChange={(e) => setNewColor((c) => ({ ...c, name: e.target.value }))}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addColor(); } }} />
            </div>
            <div>
              <span className="block text-xs text-muted">Tom</span>
              <ColorPicker part={part} hex={newColor.hex} name={newColor.name} photos={images.map((i) => i.url)} label="Escolher o tom da nova cor (conta-gotas e paleta)"
                onPick={(v) => setNewColor({ hex: v.hex, name: v.name })} />
            </div>
            <button type="button" className="btn-dark h-11" onClick={addColor}>Adicionar cor</button>
          </div>
        </div>

        {images.length > 0 && (
          <DetectedPanel suggestions={colorSuggestions} others={otherSuggestions} part={part} detecting={detecting} onAdd={addSuggested} hasColors={colors.length > 0} />
        )}

        {colors.length > 0 && sizes.length > 0 ? (
          <div className="relative overflow-x-auto rounded-xl border border-line">
            <table className="w-full text-sm">
              <thead className="bg-blush/60 text-wine">
                <tr>
                  <th className="p-3 text-left">Cor</th>
                  {sizes.map((s) => <th key={s} className="p-3 text-center">{s}</th>)}
                  <th className="p-3"><span className="sr-only">Ações</span></th>
                </tr>
              </thead>
              <tbody>
                {colors.map((c) => (
                  <tr key={c.key} className="border-t border-line">
                    <td className="p-2">
                      <div className="flex items-center gap-2 min-w-48">
                        <ColorPicker part={part} size="sm" hex={c.hex} name={c.name} label={`Escolher o tom da cor ${c.name}`}
                          photos={[...images.filter((i) => i.colorKey === c.key), ...images.filter((i) => i.colorKey !== c.key)].map((i) => i.url)}
                          onPick={(v) => setColors((cs) => cs.map((x) => x.key === c.key ? { ...x, hex: v.hex, name: v.name || x.name } : x))} />
                        <input aria-label="Nome da cor" className="input h-9" value={c.name}
                          onChange={(e) => setColors((cs) => cs.map((x) => x.key === c.key ? { ...x, name: e.target.value } : x))} />
                      </div>
                    </td>
                    {sizes.map((s) => (
                      <td key={s} className="p-2 text-center">
                        <input aria-label={`Estoque ${c.name} ${s}`} inputMode="numeric" className="input h-9 w-16 text-center px-1"
                          value={stock[`${c.key}|${s}`] ?? ""} placeholder="0"
                          onChange={(e) => setStock((st) => ({ ...st, [`${c.key}|${s}`]: e.target.value.replace(/\D/g, "") }))} />
                        <span className="block text-[10px] text-muted mt-1">{sku(c, s)}</span>
                      </td>
                    ))}
                    <td className="p-2 text-right">
                      <button type="button" onClick={() => removeColor(c.key)} className="text-sm text-red-700 hover:underline px-2 py-2">Remover</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-muted">Escolha os tamanhos e adicione as cores para preencher o estoque.</p>
        )}
      </Section>

      <Section title="4. Fotos" subtitle="A primeira foto de cada cor é a capa da vitrine. Use fotos verticais (4:5).">
        {colors.length === 0 && <p className="text-sm text-muted">Adicione as cores primeiro para separar as fotos por cor.</p>}
        {[...colors.map((c) => ({ key: c.key as string | null, label: c.name, hex: c.hex })), { key: null, label: "Fotos gerais (todas as cores)", hex: "" }].map((g) => {
          const list = images.filter((i) => i.colorKey === g.key);
          const inputId = `up-${g.key ?? "geral"}`;
          return (
            <div key={g.key ?? "geral"} className="rounded-xl border border-line p-4">
              <div className="flex items-center gap-2 mb-3">
                {g.hex && <span className="w-4 h-4 rounded-full border border-line" style={{ background: g.hex }} />}
                <strong className="text-wine">{g.label}</strong>
                <span className="text-xs text-muted">{list.length} foto(s)</span>
              </div>
              {g.key === null && list.length > 0 && colorSuggestions.length > 0 && (
                <DetectedPanel suggestions={colorSuggestions} others={otherSuggestions} part={part} detecting={detecting} onAdd={addSuggested} hasColors={colors.length > 0} compact />
              )}
              <div className="flex flex-wrap gap-3">
                {list.map((img, idx) => (
                  <figure key={img.key} className="w-28">
                    <div className="relative w-28 h-36 rounded-lg overflow-hidden bg-blush">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={img.url} alt="" className="w-full h-full object-cover" />
                      {idx === 0 && <span className="absolute top-1 left-1 bg-white/95 text-[10px] font-semibold text-rose-dark rounded-full px-2 py-0.5">CAPA</span>}
                      {img.file && <span className="absolute bottom-1 left-1 bg-wine text-white text-[10px] rounded-full px-2 py-0.5">nova</span>}
                      {!!detected[img.url]?.main.length && (
                        <span className="absolute bottom-1 right-1 flex gap-0.5 rounded-full bg-white/90 p-0.5" title={"Cor da peça: " + detected[img.url].main.map((c) => c.name).join(", ")}>
                          {detected[img.url].main.map((c) => <span key={c.name} className="w-3 h-3 rounded-full border border-black/15" style={{ background: c.hex }} />)}
                        </span>
                      )}
                    </div>
                    <figcaption className="flex justify-between mt-1">
                      <button type="button" aria-label="Mover para a esquerda" onClick={() => moveImage(img.key, -1)} disabled={idx === 0} className="w-8 h-8 rounded-lg hover:bg-blush disabled:opacity-30">←</button>
                      <button type="button" aria-label="Excluir foto" onClick={() => removeImage(img.key)} className="w-8 h-8 rounded-lg text-red-700 hover:bg-red-50">✕</button>
                      <button type="button" aria-label="Mover para a direita" onClick={() => moveImage(img.key, 1)} disabled={idx === list.length - 1} className="w-8 h-8 rounded-lg hover:bg-blush disabled:opacity-30">→</button>
                    </figcaption>
                  </figure>
                ))}
                <label htmlFor={inputId} className="w-28 h-36 rounded-lg border-2 border-dashed border-rose-light grid place-items-center text-center text-sm text-rose-dark cursor-pointer hover:bg-blush">
                  + Adicionar<br />fotos
                </label>
                <input id={inputId} type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only"
                  onChange={(e) => { addFiles(g.key, e.target.files); e.target.value = ""; }} />
              </div>
            </div>
          );
        })}
      </Section>

      <Section title="5. Tabela de medidas (cm)" subtitle="Medidas da peça esticada na mesa. Deixe em branco o que não se aplica.">
        {sizes.length ? (
          <div className="relative overflow-x-auto rounded-xl border border-line">
            <table className="w-full text-sm">
              <thead className="bg-blush/60 text-wine"><tr>
                <th className="p-3 text-left">Tamanho</th><th className="p-3">Busto</th><th className="p-3">Cintura</th><th className="p-3">Quadril</th><th className="p-3">Comprimento</th><th className="p-3">Manga</th>
              </tr></thead>
              <tbody>
                {sizes.map((s) => (
                  <tr key={s} className="border-t border-line">
                    <td className="p-3 font-semibold text-wine">{s}</td>
                    {(["bust", "waist", "hip", "length", "sleeve"] as const).map((k) => (
                      <td key={k} className="p-2 text-center">
                        <input aria-label={`${k} ${s}`} inputMode="decimal" className="input h-9 w-20 text-center px-1"
                          value={measures[s]?.[k] ?? ""}
                          onChange={(e) => setMeasures((m) => ({ ...m, [s]: { ...(m[s] ?? { bust: "", waist: "", hip: "", length: "", sleeve: "" }), [k]: e.target.value } }))} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="text-sm text-muted">Escolha os tamanhos na seção 3.</p>}
        <Field label="Informação da modelo" hint="Aparece na página do produto.">
          <input className="input" value={info.model_info} onChange={(e) => set("model_info", e.target.value)} placeholder="A modelo tem 1,68 m e veste P" />
        </Field>
      </Section>

      <Section title="6. Envio" subtitle="Peça já embalada. Usado para calcular o frete.">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <Field label="Peso (g)"><input className="input" inputMode="numeric" value={info.weight_g} onChange={(e) => set("weight_g", e.target.value)} placeholder="150" /></Field>
          <Field label="Comprimento (cm)"><input className="input" inputMode="decimal" value={info.length_cm} onChange={(e) => set("length_cm", e.target.value)} placeholder="20" /></Field>
          <Field label="Largura (cm)"><input className="input" inputMode="decimal" value={info.width_cm} onChange={(e) => set("width_cm", e.target.value)} placeholder="15" /></Field>
          <Field label="Altura (cm)"><input className="input" inputMode="decimal" value={info.height_cm} onChange={(e) => set("height_cm", e.target.value)} placeholder="3" /></Field>
        </div>
      </Section>

      <Section title="7. Visibilidade">
        <label className="flex items-center gap-3 text-[15px]">
          <input type="checkbox" className="w-5 h-5 accent-[#b04f6b]" checked={info.active} onChange={(e) => set("active", e.target.checked)} />
          Mostrar este produto no site
        </label>
        <label className="flex items-center gap-3 text-[15px]">
          <input type="checkbox" className="w-5 h-5 accent-[#b04f6b]" checked={info.featured} onChange={(e) => set("featured", e.target.checked)} />
          Mostrar em “Destaques DUA” na página inicial
        </label>
      </Section>

      <div className="fixed bottom-0 left-0 right-0 md:left-60 bg-white/95 backdrop-blur border-t border-line px-4 sm:px-8 py-3 flex flex-wrap items-center gap-3 z-20">
        <button type="button" onClick={save} disabled={saving} className="btn-primary">{saving ? "Salvando..." : "Salvar produto"}</button>
        {product && <button type="button" onClick={remove} disabled={saving} className="btn h-12 text-red-700 hover:bg-red-50">Excluir</button>}
        {msg && <p role="status" className={`text-sm ${msg.type === "ok" ? "text-[#1d5b22]" : "text-red-700"}`}>{msg.text}</p>}
      </div>
    </div>
  );
}

/** Sugestões de cor achadas nas fotos. Nada é cadastrado sem a pessoa tocar em uma delas. */
function DetectedPanel({ suggestions, others, part, detecting, onAdd, hasColors, compact }: {
  suggestions: ColorSuggestion[]; others: ColorSuggestion[]; part: GarmentPart; detecting: boolean;
  onAdd: (c: ColorSuggestion) => void; hasColors: boolean; compact?: boolean;
}) {
  if (!detecting && suggestions.length === 0 && compact) return null;
  return (
    <div className={`rounded-xl bg-blush/60 ${compact ? "p-3 mb-3" : "p-4"} flex flex-col gap-2`} aria-live="polite">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <strong className="text-sm text-wine">Cor da peça nas fotos{part !== "full" ? ` (${PART_SHORT[part]})` : ""}</strong>
        <span className="text-xs text-muted">
          {detecting ? "Analisando as fotos…" : suggestions.length ? "Toque para adicionar. Confira o nome e o tom antes de salvar." : hasColors ? "As cores das fotos já estão na lista." : "Não encontramos uma cor clara. Use o botão Tom e toque na peça."}
        </span>
      </div>
      {suggestions.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {suggestions.map((c) => (
            <button key={c.name} type="button" onClick={() => onAdd(c)} aria-label={`Adicionar a cor ${c.name}`}
              title={`${c.hex.toUpperCase()} · em ${c.photos} foto(s)`}
              className="h-10 pl-1.5 pr-3 rounded-full bg-white border border-[#ebc9d2] hover:border-wine flex items-center gap-2 text-sm text-ink">
              <span className="w-7 h-7 rounded-full border border-black/10" style={{ background: c.hex }} aria-hidden />
              {c.name}
              <span className="text-xs text-muted">{c.photos} foto{c.photos > 1 ? "s" : ""}</span>
              <span className="text-wine font-semibold" aria-hidden>+</span>
            </button>
          ))}
        </div>
      )}
      {!detecting && others.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          <span>Também nas fotos (outra peça do look):</span>
          {others.map((c) => (
            <button key={c.name} type="button" onClick={() => onAdd(c)} aria-label={`Adicionar a cor ${c.name}, de outra peça`} className="inline-flex items-center gap-1 underline hover:text-wine">
              <span className="w-3 h-3 rounded-full border border-black/15" style={{ background: c.hex }} aria-hidden />{c.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="card p-5 sm:p-6 flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold text-wine">{title}</h2>
        {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="block text-xs text-muted mt-1">{hint}</span>}
    </label>
  );
}
