"use client";
import CategoryIcon from "@/components/CategoryIcon";
import { CopyFromProduct, DescriptionPicks, SuggestInput, usedValues, type CopyPart, type DetailSource } from "./DetailHelpers";
import { useDetectedColors } from "./useDetectedColors";
import { PART_LABEL, PART_SHORT, partFromCategory, type GarmentPart } from "@/lib/colorDetect";
import { useEffect, useMemo, useRef, useState } from "react";
import { ConfirmDelete } from "./ProductsList";
import { deleteProducts } from "@/lib/admin/deleteProducts";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { brl, makeSku, slugify } from "@/lib/format";
import { MIN_GOOD_SIDE, prepareImage } from "@/lib/image";
import type { SavedColor } from "@/lib/admin/savedColors";
import { HEX_RE, rgbToLab, toRgb } from "@/lib/colors";
import { BADGES, SIZES, type Badge, type Category, type ProductFull } from "@/lib/types";

type ColorRow = { key: string; name: string; hex: string };
type Img = {
  key: string; id?: string; url: string; path?: string; publicUrl?: string; colorKey: string | null;
  file?: File; status: "uploading" | "ready" | "error";
  /** foto nova esperando a cor ser lida para ir para o bloco certo */ auto: boolean;
  width?: number; height?: number;
};
type MeasureRow = { bust: string; waist: string; hip: string; length: string; sleeve: string };

const STEPS = ["Peça", "Fotos", "Cores e estoque", "Nome e preço", "Detalhes"];
const uid = () => Math.random().toString(36).slice(2, 10);
const num = (s: string) => (s.trim() === "" ? null : Number(s.replace(",", ".")));
const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
const same = (a: string, b: string) => plain(a).trim().toLowerCase() === plain(b).trim().toLowerCase();

/** Distância entre dois tons (quanto menor, mais parecidos). */
function toneDist(a: string, b: string) {
  if (!HEX_RE.test(a) || !HEX_RE.test(b)) return Infinity;
  const la = rgbToLab(...(toRgb(a) as [number, number, number])), lb = rgbToLab(...(toRgb(b) as [number, number, number]));
  return Math.hypot(la[0] - lb[0], la[1] - lb[1], la[2] - lb[2]);
}
/** Acima disso, a cor da foto não parece nenhuma cor cadastrada. */
const FAR = 30;

/** Código sugerido pelo nome: "Blusa Decote Coração" → BLU-DECO. */
function suggestCode(name: string) {
  const skip = new Set(["DE", "DA", "DO", "DAS", "DOS", "COM", "EM", "E", "A", "O"]);
  const words = plain(name).toUpperCase().replace(/[^A-Z0-9 ]/g, " ").split(/\s+/).filter((w) => w && !skip.has(w));
  return words.slice(0, 2).map((w, i) => w.slice(0, i === 0 ? 3 : 4)).join("-");
}

export default function ProductForm({
  product, template, categories, pixDiscount, installments = 6, library = [], codes = [], registry = [],
}: { product?: ProductFull; template?: ProductFull; categories: Category[]; pixDiscount: number; installments?: number; library?: DetailSource[]; codes?: string[]; registry?: SavedColor[] }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const editing = !!product;
  // "Duplicar": começa um produto novo com os dados de outro (sem código, estoque e fotos)
  const src = product ?? template;

  // ---------- estado inicial a partir do produto ----------
  const initialColors: ColorRow[] = useMemo(() => {
    const seen = new Map<string, ColorRow>();
    [...(src?.product_variants ?? [])].sort((a, b) => a.position - b.position).forEach((v) => {
      if (!seen.has(v.color)) seen.set(v.color, { key: uid(), name: v.color, hex: v.color_hex ?? "#f4eee6" });
    });
    // produto novo: começa com todas as cores cadastradas
    if (!src) return registry.map((c) => ({ key: uid(), name: c.name, hex: c.hex }));
    return [...seen.values()];
  }, [src, registry]);

  const [step, setStep] = useState(1);
  const [cats, setCats] = useState(categories);
  const [info, setInfo] = useState({
    code: product?.code ?? "", name: product?.name ?? (template ? `${template.name} (cópia)` : ""), category_id: src?.category_id ?? "",
    collection: src?.collection ?? "", description: src?.description ?? "", fabric: src?.fabric ?? "",
    care: src?.care ?? "", price: str(src?.price), promo_price: str(src?.promo_price), pix_price: str(src?.pix_price),
    badge: (src?.badge ?? "") as Badge | "", weight_g: str(src?.weight_g), length_cm: str(src?.length_cm),
    width_cm: str(src?.width_cm), height_cm: str(src?.height_cm), model_info: src?.model_info ?? "",
    featured: product?.featured ?? false, active: src?.active ?? true,
  });
  const set = (k: keyof typeof info, v: string | boolean) => setInfo((s) => ({ ...s, [k]: v }));
  const [codeTouched, setCodeTouched] = useState(editing);

  const [colors, setColors] = useState<ColorRow[]>(initialColors);
  /** Coloca a cor no topo da lista: ela vira a cor de destaque (foto da vitrine e cor que abre no produto). */
  function featureColor(key: string) {
    setColors((cs) => { const c = cs.find((x) => x.key === key); return c ? [c, ...cs.filter((x) => x.key !== key)] : cs; });
    requestAnimationFrame(() => document.getElementById(`cor-${key}`)?.scrollIntoView({ behavior: "smooth", block: "center" }));
  }
  const [sizes, setSizes] = useState<string[]>(() => {
    const s = new Set((src?.product_variants ?? []).map((v) => v.size));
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
    src?.size_measures?.forEach((r) => {
      m[r.size] = { bust: str(r.bust), waist: str(r.waist), hip: str(r.hip), length: str(r.length), sleeve: str(r.sleeve) };
    });
    return m;
  });
  const [images, setImages] = useState<Img[]>(() =>
    [...(product?.product_images ?? [])].sort((a, b) => a.position - b.position).map((i) => ({
      key: uid(), id: i.id, url: i.url, path: i.path, publicUrl: i.url, status: "ready" as const, auto: false,
      colorKey: initialColors.find((c) => c.name === i.color)?.key ?? null,
    })),
  );
  const imagesRef = useRef(images);
  useEffect(() => { imagesRef.current = images; }, [images]);
  const [removed, setRemoved] = useState<{ id: string; path: string }[]>([]);
  const [picking, setPicking] = useState(false);
  const [customSize, setCustomSize] = useState("");
  const [saving, setSaving] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const price = num(info.price) ?? 0;
  const promo = num(info.promo_price);
  const finalP = promo ?? price;
  const pixOwn = num(info.pix_price);
  const pixAuto = Math.round(finalP * (1 - pixDiscount) * 100) / 100;
  const pixP = pixOwn !== null ? Math.min(pixOwn, finalP) : pixAuto;
  const pixSave = finalP > 0 ? finalP - pixP : 0;
  const codeSet = useMemo(() => new Set(codes.map((c) => c.toUpperCase())), [codes]);
  const codeTaken = !!info.code.trim() && codeSet.has(info.code.trim().toUpperCase());
  const sku = (c: ColorRow, s: string) => makeSku(info.code || "COD", c.name, s);
  const colorTotal = (c: ColorRow) => sizes.reduce((t, z) => t + (parseInt(stock[`${c.key}|${z}`] || "0", 10) || 0), 0);

  // ---------- tipo de peça (para a cor ser lida da peça certa) ----------
  const categoryName = cats.find((c) => c.id === info.category_id)?.name ?? "";
  const autoPart = partFromCategory(categoryName, info.name);
  const [partChoice, setPartChoice] = useState<GarmentPart | null>(null);
  const part = partChoice ?? autoPart;

  // ---------- cor lida em cada foto ----------
  const { found: detected, pending: detecting } = useDetectedColors(images.map((i) => i.url), part);

  // foto nova: assim que a cor é lida, vai para o bloco daquela cor (cria o bloco se a cor for nova)
  useEffect(() => {
    const ready = images.filter((i) => i.auto && detected[i.url]);
    if (!ready.length) return;
    const created: ColorRow[] = [];
    const assign = new Map<string, string | null>();
    for (const img of ready) {
      const top = detected[img.url].main[0];
      if (!top) { assign.set(img.key, null); continue; }
      const pool = [...colors, ...created];
      let c = pool.find((x) => same(x.name, top.name));
      if (!c) {
        // a cor cadastrada (ou já no produto) mais parecida com a da foto
        const regOut = registry.filter((r) => !pool.some((x) => same(x.name, r.name)));
        let best: { name: string; hex: string; key?: string } | null = null, bd = Infinity;
        for (const x of [...pool, ...regOut]) { const d = toneDist(x.hex, top.hex); if (d < bd) { bd = d; best = x; } }
        if (best && bd <= FAR) {
          c = pool.find((x) => x.key === best!.key) ?? { key: uid(), name: best.name, hex: best.hex };
          if (!pool.includes(c)) created.push(c);
        } else { c = { key: uid(), name: top.name, hex: top.hex }; created.push(c); }
      }
      assign.set(img.key, c.key);
    }
    if (created.length) setColors((cs) => [...cs, ...created]);
    setImages((imgs) => imgs.map((i) => (assign.has(i.key) ? { ...i, colorKey: assign.get(i.key)!, auto: false } : i)));
  }, [detected, images, colors, registry]);

  // aviso ao sair com fotos novas ainda não salvas
  const unsaved = images.some((i) => !i.id);
  useEffect(() => {
    if (!unsaved) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [unsaved]);

  // ---------- categorias ----------
  const [newCat, setNewCat] = useState<string | null>(null);
  async function createCategory() {
    const name = (newCat ?? "").trim();
    if (!name) return;
    const existing = cats.find((c) => same(c.name, name));
    if (existing) { set("category_id", existing.id); setNewCat(null); return; }
    const { data, error } = await supabase.from("categories")
      .insert({ name, slug: slugify(name), position: cats.length }).select("*").single();
    if (error) return setMsg({ type: "err", text: `Não foi possível criar a categoria: ${error.message}` });
    setCats((cs) => [...cs, data as Category]);
    set("category_id", (data as Category).id);
    setNewCat(null);
  }

  // ---------- cores e tamanhos ----------
  /** Cores cadastradas que este produto ainda não tem. */
  const regOut = registry.filter((r) => !colors.some((c) => same(c.name, r.name)));
  function addRegistered(r: SavedColor) {
    if (colors.some((c) => same(c.name, r.name))) return;
    setColors((cs) => [...cs, { key: uid(), name: r.name, hex: r.hex }]);
    setMsg(null);
  }
  function removeColor(key: string) {
    const n = images.filter((i) => i.colorKey === key).length;
    if (!confirm(n ? `Remover esta cor e as ${n} foto(s) dela?` : "Remover esta cor?")) return;
    setColors((cs) => cs.filter((c) => c.key !== key));
    images.filter((i) => i.colorKey === key).forEach((i) => removeImage(i.key));
  }
  function toggleSize(s: string) {
    setSizes((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s].sort((a, b) => {
      const ia = SIZES.indexOf(a), ib = SIZES.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    })));
  }

  // ---------- fotos: envio na hora, em alta qualidade ----------
  async function upload(key: string, file: File) {
    setImages((imgs) => imgs.map((i) => (i.key === key ? { ...i, status: "uploading" } : i)));
    try {
      const prep = await prepareImage(file);
      setImages((imgs) => imgs.map((i) => (i.key === key ? { ...i, width: prep.width, height: prep.height } : i)));
      const path = `${product?.id ?? "novos"}/${Date.now()}-${uid()}.${prep.ext}`;
      const up = await supabase.storage.from("produtos").upload(path, prep.blob, { contentType: prep.type, cacheControl: "31536000" });
      if (up.error) throw up.error;
      if (!imagesRef.current.some((i) => i.key === key)) { await supabase.storage.from("produtos").remove([path]); return; }
      const publicUrl = supabase.storage.from("produtos").getPublicUrl(path).data.publicUrl;
      setImages((imgs) => imgs.map((i) => (i.key === key ? { ...i, path, publicUrl, status: "ready" } : i)));
    } catch {
      setImages((imgs) => imgs.map((i) => (i.key === key ? { ...i, status: "error" } : i)));
    }
  }
  function addFiles(colorKey: string | null, files: FileList | File[] | null) {
    if (!files) return;
    const all = [...files];
    const list = all.filter((f) => /^image\/(jpeg|png|webp)$/.test(f.type));
    if (list.length < all.length) setMsg({ type: "err", text: "Use fotos JPG, PNG ou WebP." });
    const added: Img[] = list.map((f) => ({ key: uid(), url: URL.createObjectURL(f), colorKey, file: f, status: "uploading", auto: colorKey === null }));
    setImages((imgs) => [...imgs, ...added]);
    added.forEach((a) => upload(a.key, a.file!));
  }
  function moveImage(key: string, dir: -1 | 1) {
    setImages((imgs) => {
      const img = imgs.find((i) => i.key === key)!;
      const group = imgs.filter((i) => i.colorKey === img.colorKey && !i.auto);
      const swap = group[group.indexOf(img) + dir];
      if (!swap) return imgs;
      const a = imgs.indexOf(img), b = imgs.indexOf(swap);
      const copy = [...imgs];
      [copy[a], copy[b]] = [copy[b], copy[a]];
      return copy;
    });
  }
  /** Troca a cor da foto; "reg:Nome" é uma cor cadastrada que o produto ainda não tem. */
  function pickImageColor(key: string, value: string) {
    if (value.startsWith("reg:")) {
      const r = registry.find((x) => x.name === value.slice(4));
      if (!r) return;
      const c = { key: uid(), name: r.name, hex: r.hex };
      setColors((cs) => [...cs, c]);
      return setImageColor(key, c.key);
    }
    setImageColor(key, value || null);
  }
  function setImageColor(key: string, colorKey: string | null) {
    setImages((imgs) => imgs.map((i) => (i.key === key ? { ...i, colorKey, auto: false } : i)));
  }
  /** Move a foto para a cor com esse nome (cria a cor se não existir). */
  function moveToNamed(key: string, name: string, hex: string) {
    let c = colors.find((x) => same(x.name, name));
    if (!c) { c = { key: uid(), name, hex }; const nc = c; setColors((cs) => [...cs, nc]); }
    setImageColor(key, c.key);
  }
  function removeImage(key: string) {
    const img = imagesRef.current.find((i) => i.key === key);
    if (img?.id && img.path) setRemoved((r) => [...r, { id: img.id!, path: img.path! }]);
    else if (img?.path) supabase.storage.from("produtos").remove([img.path]);
    setImages((imgs) => imgs.filter((i) => i.key !== key));
  }

  // ---------- conferência de cada etapa ----------
  function problem(n: number): string | null {
    if (n === 1 && cats.length > 0 && !info.category_id) return "Escolha a categoria da peça.";
    if (n === 2 && images.some((i) => i.auto)) return "Espere o painel terminar de ler as cores das fotos.";
    if (n === 3 && sizes.length === 0) return "Escolha pelo menos um tamanho.";
    if (n === 3 && colors.length === 0) return "Adicione pelo menos uma cor.";
    if (n === 3 && !editing && !colors.some((c) => colorTotal(c) > 0)) return "Digite a quantidade de pelo menos uma cor.";
    if (n === 4) {
      if (!info.name.trim()) return "Escreva o nome do produto.";
      if (!info.code.trim()) return "Preencha o código do produto.";
      if (!(price > 0)) return "Informe o preço.";
      if (promo !== null && promo >= price) return "O preço promocional deve ser menor que o preço no cartão.";
      if (pixOwn !== null && !(pixOwn > 0)) return "O preço no Pix precisa ser maior que zero (ou deixe vazio).";
      if (pixOwn !== null && pixOwn > finalP) return `O preço no Pix não pode ser maior que o preço no cartão (${brl(finalP)}).`;
    }
    return null;
  }
  function go(n: number) { setMsg(null); setStep(n); window.scrollTo({ top: 0, behavior: "smooth" }); }
  function next() {
    const p = problem(step);
    if (p) return setMsg({ type: "err", text: p });
    go(step + 1);
  }

  // ---------- salvar ----------
  async function save(publish?: boolean) {
    setMsg(null);
    for (let n = 1; n <= 4; n++) {
      const p = problem(n);
      if (p) { setStep(n); return setMsg({ type: "err", text: p }); }
    }
    if (images.some((i) => i.status === "uploading")) return setMsg({ type: "err", text: "Espere as fotos terminarem de enviar." });
    if (images.some((i) => i.status === "error")) { setStep(2); return setMsg({ type: "err", text: "Uma foto não foi enviada. Toque em “Tentar de novo” ou exclua a foto." }); }
    const code = info.code.trim().toUpperCase();
    const active = publish === undefined ? info.active : publish;

    setSaving(true);
    try {
      const payload = {
        code, name: info.name.trim(), category_id: info.category_id || null, collection: info.collection || null,
        description: info.description || null, fabric: info.fabric || null, care: info.care || null,
        price, promo_price: promo, pix_price: pixOwn, badge: info.badge || null, weight_g: num(info.weight_g),
        length_cm: num(info.length_cm), width_cm: num(info.width_cm), height_cm: num(info.height_cm),
        model_info: info.model_info || null, featured: info.featured, active,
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

      // produto novo: a cor sem nenhuma peça sai do produto (e as fotos dela também)
      const dropped = editing ? [] : colors.filter((c) => colorTotal(c) === 0);
      const droppedImgs = images.filter((i) => dropped.some((c) => c.key === i.colorKey));
      const dropPaths = droppedImgs.map((i) => i.path).filter((x): x is string => !!x);
      if (dropPaths.length) await supabase.storage.from("produtos").remove(dropPaths);
      // cores com foto primeiro: a primeira é a de destaque (capa da vitrine)
      const kept = colors.filter((c) => !dropped.includes(c));
      const hasPhoto = (c: ColorRow) => images.some((i) => !i.auto && i.colorKey === c.key);
      const saveColors = [...kept.filter(hasPhoto), ...kept.filter((c) => !hasPhoto(c))];

      // variações (cor × tamanho)
      const existing = product?.product_variants ?? [];
      const wanted = saveColors.flatMap((c, ci) => sizes.map((s, si) => ({
        color: c.name.trim(), color_hex: c.hex, size: s, stock: Math.max(0, parseInt(stock[`${c.key}|${s}`] || "0", 10) || 0),
        sku: sku(c, s), position: ci * 100 + si,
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

      // fotos: já foram enviadas; aqui só grava a cor e a ordem de cada uma
      if (removed.length) {
        await supabase.storage.from("produtos").remove(removed.map((r) => r.path));
        await supabase.from("product_images").delete().in("id", removed.map((r) => r.id));
      }
      const groups = [null, ...saveColors.map((c) => c.key)];
      const savedIds = new Map<string, string>();
      for (const g of groups) {
        const list = images.filter((i) => i.colorKey === g);
        const colorName = colors.find((c) => c.key === g)?.name.trim() ?? null;
        for (let pos = 0; pos < list.length; pos++) {
          const img = list[pos];
          if (img.id) {
            await supabase.from("product_images").update({ color: colorName, position: pos }).eq("id", img.id);
          } else if (img.path && img.publicUrl) {
            const { data, error } = await supabase.from("product_images")
              .insert({ product_id: id, color: colorName, path: img.path, url: img.publicUrl, position: pos }).select("id").single();
            if (error) throw error;
            savedIds.set(img.key, data.id as string);
          }
        }
      }

      setImages((imgs) => imgs.filter((i) => !droppedImgs.includes(i)).map((i) => (savedIds.has(i.key) ? { ...i, id: savedIds.get(i.key) } : i)));
      if (dropped.length) setColors(saveColors);
      setRemoved([]);
      setMsg({ type: "ok", text: active ? "Produto salvo!" : "Rascunho salvo. Ele não aparece na loja até você publicar." });
      // produto novo: volta para um cadastro em branco, com o aviso de sucesso no topo
      if (!product) { router.replace(`/admin/produtos/novo?salvo=${id}`); window.scrollTo({ top: 0 }); }
      else router.refresh();
    } catch (e) {
      const err = e as { message?: string; code?: string };
      setMsg({ type: "err", text: err.code === "23505" ? "Já existe um produto com esse código." : `Não foi possível salvar: ${err.message}` });
    } finally {
      setSaving(false);
    }
  }

  // ---------- reaproveitar detalhes de outros produtos ----------
  const used = useMemo(() => ({
    fabric: usedValues(library, "fabric"), care: usedValues(library, "care"),
    model_info: usedValues(library, "model_info"), collection: usedValues(library, "collection"),
  }), [library]);

  function copyFrom(src: DetailSource, parts: CopyPart[]) {
    const done: string[] = [];
    const patch: Partial<typeof info> = {};
    if (parts.includes("description") && src.description) { patch.description = src.description; done.push("descrição"); }
    if (parts.includes("fabric") && src.fabric) { patch.fabric = src.fabric; done.push("tecido"); }
    if (parts.includes("care") && src.care) { patch.care = src.care; done.push("cuidados"); }
    if (parts.includes("model_info") && src.model_info) { patch.model_info = src.model_info; done.push("info da modelo"); }
    if (parts.includes("package")) {
      Object.assign(patch, { weight_g: str(src.weight_g), length_cm: str(src.length_cm), width_cm: str(src.width_cm), height_cm: str(src.height_cm) });
      done.push("peso e embalagem");
    }
    setInfo((s) => ({ ...s, ...patch }));
    let note = "";
    if (parts.includes("measures")) {
      const match = src.measures.filter((m) => sizes.includes(m.size));
      if (match.length) {
        setMeasures((cur) => {
          const n = { ...cur };
          match.forEach((m) => { n[m.size] = { bust: str(m.bust), waist: str(m.waist), hip: str(m.hip), length: str(m.length), sleeve: str(m.sleeve) }; });
          return n;
        });
        done.push(`medidas (${match.map((m) => m.size).join(", ")})`);
      } else note = " As medidas não foram copiadas porque os tamanhos são diferentes.";
    }
    return done.length ? `Copiado de "${src.name}": ${done.join(", ")}. Confira e salve.${note}` : `Nada copiado.${note}`;
  }

  const [askDelete, setAskDelete] = useState(false);
  async function remove() {
    if (!product) return;
    setSaving(true);
    const err = await deleteProducts(supabase, [product.id], (product.product_images ?? []).map((i) => i.path).filter(Boolean));
    setSaving(false);
    if (err) { setAskDelete(false); return setMsg({ type: "err", text: `Não foi possível excluir: ${err}` }); }
    router.replace("/admin/produtos");
    router.refresh();
  }
  async function hideOnly() {
    if (!product) return;
    setSaving(true);
    const { error } = await supabase.from("products").update({ active: false }).eq("id", product.id);
    setSaving(false); setAskDelete(false);
    if (error) return setMsg({ type: "err", text: error.message });
    set("active", false);
    setMsg({ type: "ok", text: "Produto ocultado. Ele não aparece mais na loja." });
    router.refresh();
  }

  const totalStock = colors.reduce((s, c) => s + colorTotal(c), 0);
  const colorHasPhoto = (c: ColorRow) => images.some((i) => !i.auto && i.colorKey === c.key);
  const photoColors = colors.filter(colorHasPhoto);
  const stockRows = [...photoColors, ...colors.filter((c) => !colorHasPhoto(c))];
  const zeroColors = colors.filter((c) => colorTotal(c) === 0);
  const zeroWithPhoto = zeroColors.filter(colorHasPhoto);
  const cover = images.find((i) => !i.auto && i.colorKey === photoColors[0]?.key) ?? images.find((i) => !i.auto);
  const pending = images.filter((i) => i.auto);
  const general = images.filter((i) => !i.auto && i.colorKey === null);


  const tile = (img: Img, idx: number, groupLen: number, color: ColorRow | null) => {
    const det = detected[img.url];
    const top = det?.main[0];
    const small = img.width && img.height && Math.max(img.width, img.height) < MIN_GOOD_SIDE;
    // com cores cadastradas, a foto já vai para a cor cadastrada mais parecida: não sugere nomes de fora
    const mismatch = !registry.length && color && top && !same(top.name, color.name) ? top : null;
    return (
      <figure key={img.key} className="w-32 sm:w-36" data-testid="foto">
        <div className="relative aspect-[4/5] rounded-xl overflow-hidden bg-blush">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={img.url} alt="" className="w-full h-full object-cover" />
          {idx === 0 && color && <span className="absolute top-1.5 left-1.5 bg-white/95 text-[10px] font-semibold text-rose-dark rounded-full px-2 py-0.5">CAPA</span>}
          {img.status === "uploading" && (
            <span className="absolute left-2 right-2 bottom-2 h-1.5 rounded-full bg-white/70 overflow-hidden" role="status" aria-label="Enviando a foto">
              <span className="block h-full w-1/3 bg-wine rounded-full animate-[upload_1.1s_ease-in-out_infinite]" />
            </span>
          )}
          {img.status === "error" && (
            <span className="absolute inset-0 bg-white/85 grid place-items-center text-center p-2 text-xs text-red-700">
              <span>Falhou o envio<br />
                <button type="button" className="underline font-semibold mt-1" onClick={() => img.file && upload(img.key, img.file)}>Tentar de novo</button>
              </span>
            </span>
          )}
          {!det && img.status !== "error" && (
            <span className="absolute inset-x-0 top-0 bg-white/85 text-[11px] text-wine font-semibold text-center py-1">Lendo a cor…</span>
          )}
          {top && img.status !== "uploading" && (
            <span className="absolute left-1.5 bottom-1.5 bg-white/95 rounded-full pl-0.5 pr-2 py-0.5 text-[11px] flex items-center gap-1">
              <span className="w-3.5 h-3.5 rounded-full border border-black/15" style={{ background: top.hex }} />{top.name}
            </span>
          )}
          {small && <span className="absolute top-1.5 right-1.5 bg-[#fff6e5] text-[#6b4a12] text-[10px] rounded-full px-2 py-0.5" title={`${img.width}×${img.height} px`}>Foto pequena</span>}
        </div>
        {mismatch && (
          <button type="button" onClick={() => moveToNamed(img.key, mismatch.name, mismatch.hex)}
            className="mt-1 w-full text-[11px] text-[#6b4a12] bg-[#fff6e5] rounded-lg px-1.5 py-1 text-left">
            Parece <strong>{mismatch.name}</strong>. Mover?
          </button>
        )}
        {!img.auto && (
          <figcaption className="mt-1 flex flex-col gap-1">
            <label className="sr-only" htmlFor={`cor-${img.key}`}>Cor desta foto</label>
            <select id={`cor-${img.key}`} className="input h-8 text-xs px-2" value={img.colorKey ?? ""} onChange={(e) => pickImageColor(img.key, e.target.value)}>
              {colors.map((c) => <option key={c.key} value={c.key}>{c.name || "Sem nome"}</option>)}
              {regOut.map((r) => <option key={`reg-${r.name}`} value={`reg:${r.name}`}>{r.name}</option>)}
              <option value="">Todas as cores</option>
            </select>
            <span className="flex justify-between">
              <button type="button" aria-label="Mover para a esquerda" onClick={() => moveImage(img.key, -1)} disabled={idx === 0} className="w-8 h-8 rounded-lg hover:bg-blush disabled:opacity-30">←</button>
              <button type="button" aria-label="Excluir foto" onClick={() => removeImage(img.key)} className="w-8 h-8 rounded-lg text-red-700 hover:bg-red-50">✕</button>
              <button type="button" aria-label="Mover para a direita" onClick={() => moveImage(img.key, 1)} disabled={idx === groupLen - 1} className="w-8 h-8 rounded-lg hover:bg-blush disabled:opacity-30">→</button>
            </span>
          </figcaption>
        )}
      </figure>
    );
  };

  // ---------- tela ----------
  return (
    <div className="flex flex-col gap-5 max-w-5xl pb-28">
      {editing && (
        <div className="flex justify-end -mt-2">
          <button type="button" onClick={() => setAskDelete(true)} disabled={saving}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-full border border-[#f1c6c6] text-sm text-red-700 hover:bg-red-50">
            <svg viewBox="0 0 24 24" className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" /></svg>
            Excluir produto
          </button>
        </div>
      )}
      {askDelete && product && (
        <ConfirmDelete busy={saving} onCancel={() => setAskDelete(false)} onHide={hideOnly} onDelete={remove}
          items={[{ id: product.id, code: product.code, name: product.name, price: Number(product.price), promo_price: null, pix_price: null, active: info.active,
            category: null, stock: totalStock, colors: colors.length, image: images[0]?.publicUrl ?? null, paths: [] }]} />
      )}
      <style>{`@keyframes upload{0%{transform:translateX(-100%)}100%{transform:translateX(300%)}}`}</style>
      <nav aria-label="Etapas do cadastro">
        <ol className="flex flex-wrap gap-2">
          {STEPS.map((t, i) => {
            const n = i + 1, on = n === step, done = n < step || (editing && n !== step);
            return (
              <li key={t}>
                <button type="button" onClick={() => go(n)} aria-current={on ? "step" : undefined}
                  className={`h-10 pl-1.5 pr-4 rounded-full border flex items-center gap-2 text-sm ${on ? "bg-wine text-white border-wine" : "bg-white text-ink border-line hover:border-rose-light"}`}>
                  <span className={`w-7 h-7 rounded-full grid place-items-center text-xs font-semibold ${on ? "bg-white text-wine" : done ? "bg-rose text-white" : "bg-blush text-wine"}`}>{done && !on ? "✓" : n}</span>
                  {t}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {step === 1 && (
        <Panel title="O que você vai cadastrar?" subtitle="Escolha a categoria da peça.">
          <div className="grid grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-3" role="radiogroup" aria-label="Categoria">
            {cats.map((c) => {
              const on = info.category_id === c.id;
              return (
                <button key={c.id} type="button" role="radio" aria-checked={on} onClick={() => { set("category_id", c.id); setMsg(null); }}
                  className={`rounded-2xl border p-3 flex flex-col items-center gap-2 text-sm ${on ? "border-2 border-wine bg-blush/60 text-wine font-medium" : "border-line bg-white text-ink hover:border-rose-light"}`}>
                  <CategoryIcon name={c.name} />
                  {c.name}
                </button>
              );
            })}
            {newCat === null ? (
              <button type="button" onClick={() => setNewCat("")} className="rounded-2xl border-2 border-dashed border-rose-light p-3 text-sm text-rose-dark min-h-[104px]">+ Nova categoria</button>
            ) : (
              <div className="rounded-2xl border border-line bg-white p-3 flex flex-col gap-2 col-span-2">
                <label htmlFor="nova-cat" className="text-sm text-wine font-medium">Nome da nova categoria</label>
                <input id="nova-cat" className="input h-10" autoFocus value={newCat} placeholder="Shorts"
                  onChange={(e) => setNewCat(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); createCategory(); } }} />
                <div className="flex gap-2">
                  <button type="button" className="btn-dark h-10 px-4" onClick={createCategory}>Criar</button>
                  <button type="button" className="btn h-10 px-4 text-wine hover:bg-blush" onClick={() => setNewCat(null)}>Cancelar</button>
                </div>
              </div>
            )}
          </div>
          <div className="rounded-xl bg-blush/70 p-4 flex flex-col gap-2" role="group" aria-labelledby="part-label">
            <span id="part-label" className="text-sm font-medium text-wine">Qual peça está à venda nas fotos?</span>
            <div className="flex flex-wrap gap-2">
              {(["top", "bottom", "full"] as GarmentPart[]).map((pt) => (
                <button key={pt} type="button" aria-pressed={part === pt} onClick={() => setPartChoice(pt === autoPart ? null : pt)}
                  className={`h-10 px-4 rounded-full border text-sm ${part === pt ? "bg-wine text-white border-wine" : "bg-white text-wine border-[#ebc9d2]"}`}>
                  {PART_LABEL[pt]}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted">
              {partChoice ? "Escolhido por você." : categoryName ? `Marcado pela categoria “${categoryName}”.` : "Marcado pelo nome do produto."} Assim a cor é lida só da peça à venda, sem pegar o resto do look.
            </p>
          </div>
        </Panel>
      )}

      {step === 2 && (
        <Panel title="Fotos" subtitle="Envie as fotos de todas as cores juntas. O painel lê a cor de cada foto e separa pelas suas cores cadastradas. As quantidades vêm no próximo passo.">
          <label htmlFor="up-geral"
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }} onDragLeave={() => setDragOver(false)}
            onDrop={(e) => { e.preventDefault(); setDragOver(false); addFiles(null, e.dataTransfer.files); }}
            className={`block rounded-2xl border-2 border-dashed p-6 text-center cursor-pointer ${dragOver ? "border-wine bg-blush" : "border-rose-light bg-white hover:bg-blush/50"}`}>
            <strong className="block text-wine text-lg">Arraste as fotos aqui ou toque para escolher</strong>
            <span className="text-sm text-rose-dark">JPG, PNG ou WebP · enviadas em alta qualidade (até 2400 px)</span>
          </label>
          <input id="up-geral" type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only"
            onChange={(e) => { addFiles(null, e.target.files); e.target.value = ""; }} />
          <p className="text-xs text-muted -mt-2">
            Lendo a cor da <strong>{PART_SHORT[part]}</strong>{part === "full" ? " inteira" : " do corpo"}.{" "}
            <button type="button" className="underline text-rose-dark" onClick={() => go(1)}>Trocar</button>
          </p>

          {pending.length > 0 && (
            <div className="rounded-2xl border border-line bg-white p-4" aria-live="polite">
              <strong className="text-wine text-sm">Lendo as cores de {pending.length} foto(s)…</strong>
              <div className="flex flex-wrap gap-3 mt-3">{pending.map((img, i) => tile(img, i + 1, pending.length, null))}</div>
            </div>
          )}

          {photoColors.length > 0 && pending.length === 0 && !detecting && (
            <div className="rounded-xl bg-white border border-line px-4 py-3 flex flex-wrap items-center gap-x-3 gap-y-1" role="status">
              <span className="text-lg text-wine" aria-hidden>✓</span>
              <strong className="text-wine">{photoColors.length === 1 ? "Fotos separadas em 1 cor" : `Fotos separadas em ${photoColors.length} cores`}</strong>
              <span className="text-sm text-muted">Se o painel errar a cor de uma foto, troque embaixo dela.</span>
            </div>
          )}

          {photoColors.map((c, ci) => {
            const list = images.filter((i) => !i.auto && i.colorKey === c.key);
            // a primeira cor com foto é a de destaque: a capa da vitrine e a cor que abre no produto
            const featured = ci === 0 && photoColors.length > 1;
            const smallCount = list.filter((i) => i.width && i.height && Math.max(i.width, i.height) < MIN_GOOD_SIDE).length;
            return (
              <section key={c.key} id={`cor-${c.key}`} className={`rounded-2xl border bg-white p-4 flex flex-col gap-3 ${featured ? "border-[#c9a227] shadow-[0_0_0_2px_rgba(201,162,39,.25)]" : "border-line"}`} aria-label={`Cor ${c.name}`}>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="w-11 h-11 rounded-xl border border-black/10 shrink-0" style={{ background: c.hex }} aria-hidden />
                  <strong className="text-wine text-lg font-medium">{c.name}</strong>
                  <span className="text-xs rounded-full bg-blush text-wine px-3 py-1">{list.length} foto{list.length === 1 ? "" : "s"} · a 1ª é a capa</span>
                  {photoColors.length > 1 && (featured ? (
                    <span className="inline-flex items-center gap-1 h-9 px-3 rounded-full text-sm font-semibold bg-[#fff4d6] text-[#8a5f00]">★ Destaque na vitrine</span>
                  ) : (
                    <button type="button" onClick={() => featureColor(c.key)} aria-label={`Destacar a cor ${c.name} na vitrine`}
                      className="inline-flex items-center gap-1 h-9 px-3 rounded-full text-sm border border-[#ebc9d2] text-wine hover:border-[#c9a227] hover:bg-[#fff4d6]">☆ Destacar na vitrine</button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-3">
                  {list.map((img, i) => tile(img, i, list.length, c))}
                  <label htmlFor={`up-${c.key}`} className="w-32 sm:w-36 aspect-[4/5] rounded-xl border-2 border-dashed border-rose-light grid place-items-center text-center text-sm text-rose-dark cursor-pointer hover:bg-blush">
                    + Foto<br />desta cor
                  </label>
                  <input id={`up-${c.key}`} type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only"
                    onChange={(e) => { addFiles(c.key, e.target.files); e.target.value = ""; }} />
                </div>
                {smallCount > 0 && (
                  <p className="text-sm rounded-xl bg-[#fff6e5] border border-[#f2d39a] text-[#6b4a12] px-3 py-2">
                    {smallCount === 1 ? "1 foto é pequena" : `${smallCount} fotos são pequenas`} (menos de {MIN_GOOD_SIDE} px) e pode{smallCount === 1 ? "" : "m"} ficar borrada{smallCount === 1 ? "" : "s"} na loja. Se tiver, envie uma maior.
                  </p>
                )}
              </section>
            );
          })}

          {general.length > 0 && (
            <section className="rounded-2xl border border-line bg-white p-4 flex flex-col gap-3" aria-label="Fotos de todas as cores">
              <div>
                <strong className="text-wine">Fotos de todas as cores</strong>
                <p className="text-xs text-muted">Aparecem em qualquer cor escolhida na loja. Se a foto é de uma cor só, escolha a cor embaixo dela.</p>
              </div>
              <div className="flex flex-wrap gap-3">{general.map((img, i) => tile(img, i, general.length, null))}</div>
            </section>
          )}

          {images.length === 0 && (
            <p className="text-sm text-muted">{registry.length ? "Sem fotos ainda. Você pode seguir e enviar depois." : <>Você ainda não tem cores cadastradas. <Link href="/admin/cores" className="underline text-rose-dark">Cadastre as cores</Link> para elas já virem prontas em todo produto novo.</>}</p>
          )}
        </Panel>
      )}

      {step === 3 && (
        <Panel title="Cores e estoque" subtitle={`${totalStock} peças em estoque. ${editing ? "" : "Todas as suas cores cadastradas já estão aqui: remova as que esta peça não tem. "}O código de cada variação (SKU) é criado sozinho.`}>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Tamanhos disponíveis">
            {[...SIZES, ...sizes.filter((s) => !SIZES.includes(s))].map((s) => (
              <button type="button" key={s} onClick={() => toggleSize(s)} aria-pressed={sizes.includes(s)}
                className={`h-11 min-w-12 px-4 rounded-xl border text-[15px] font-medium ${sizes.includes(s) ? "bg-wine text-white border-wine" : "bg-white text-wine border-[#ebc9d2]"}`}>
                {s}
              </button>
            ))}
            <div className="flex gap-1">
              <label htmlFor="custom-size" className="sr-only">Outro tamanho</label>
              <input id="custom-size" className="input w-28" placeholder="Outro (ex.: 36)" value={customSize} onChange={(e) => setCustomSize(e.target.value.toUpperCase())} />
              <button type="button" aria-label="Adicionar tamanho" className="btn-outline h-11 px-4" onClick={() => { const s = customSize.trim(); if (s && !sizes.includes(s)) setSizes((x) => [...x, s]); setCustomSize(""); }}>+</button>
            </div>
          </div>
          {colors.length === 0 ? (
            <p className="text-sm text-muted">Nenhuma cor neste produto. Use “+ Adicionar cor cadastrada” abaixo{registry.length ? "" : <> ou <Link href="/admin/cores" className="underline text-rose-dark">cadastre suas cores</Link></>}.</p>
          ) : sizes.length > 0 ? (
            <div className="rounded-xl border border-line bg-white divide-y divide-line">
              {stockRows.map((c) => {
                const t = colorTotal(c);
                const nPh = images.filter((i) => !i.auto && i.colorKey === c.key).length;
                return (
                  <div key={c.key} className="p-3 flex flex-col md:flex-row md:items-center gap-2 md:gap-4">
                    <div className="md:w-64 shrink-0 flex items-center gap-2 min-w-0">
                      <span className="w-5 h-5 rounded-full border border-black/15 shrink-0" style={{ background: c.hex }} aria-hidden />
                      <span className={`truncate font-medium ${t || editing ? "text-wine" : "text-muted"}`}>{c.name}</span>
                      {nPh > 0 && <span className="text-[11px] rounded-full bg-blush text-wine px-2 py-0.5 whitespace-nowrap" title={`${nPh} foto(s)`}>📷 {nPh}</span>}
                      {!t && !editing && <span className="text-[11px] rounded-full bg-[#fde2e1] text-[#b3261e] px-2 py-0.5 whitespace-nowrap">sem peças</span>}
                      <button type="button" onClick={() => removeColor(c.key)} className="ml-auto md:hidden text-sm text-red-700 hover:underline" aria-label={`Remover a cor ${c.name}`}>Remover</button>
                    </div>
                    <div className="flex-1 grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.min(sizes.length, 4)}, minmax(0, 1fr))` }}>
                      {sizes.map((s) => (
                        <label key={s} className="flex flex-col items-center gap-0.5 min-w-0">
                          <span className="text-xs font-semibold text-wine">{s}</span>
                          <input aria-label={`Estoque ${c.name} ${s}`} inputMode="numeric" className="input h-10 w-full max-w-20 text-center px-1"
                            value={stock[`${c.key}|${s}`] ?? ""} placeholder="0"
                            onChange={(e) => setStock((st) => ({ ...st, [`${c.key}|${s}`]: e.target.value.replace(/\D/g, "") }))} />
                        </label>
                      ))}
                    </div>
                    <div className="hidden md:flex items-center gap-4 shrink-0">
                      <span className="w-10 text-center font-semibold text-wine" title="Total">{t}</span>
                      <button type="button" onClick={() => removeColor(c.key)} className="text-sm text-red-700 hover:underline" aria-label={`Remover a cor ${c.name}`}>Remover</button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : <p className="text-sm text-muted">Toque nos tamanhos que a peça tem.</p>}

          {regOut.length > 0 && (picking ? (
            <div className="rounded-2xl border border-dashed border-rose-light p-4 flex flex-col gap-2">
              <span className="text-sm text-muted">Toque na cor para adicionar a este produto:</span>
              <div className="flex flex-wrap gap-2">
                {regOut.map((r) => (
                  <button key={r.name} type="button" onClick={() => addRegistered(r)}
                    className="inline-flex items-center gap-2 h-10 pl-1.5 pr-3.5 rounded-full border border-[#ebc9d2] bg-white text-sm text-wine hover:border-rose">
                    <span className="w-6 h-6 rounded-full ring-1 ring-inset ring-black/15" style={{ background: r.hex }} aria-hidden />{r.name}
                  </button>
                ))}
              </div>
              <button type="button" className="self-start text-sm text-rose-dark hover:underline" onClick={() => setPicking(false)}>Fechar</button>
            </div>
          ) : (
            <button type="button" className="btn-outline h-11 self-start" onClick={() => setPicking(true)}>+ Adicionar cor cadastrada ({regOut.length})</button>
          ))}

          {!editing && zeroColors.length > 0 && colors.length > zeroColors.length && (
            <p className="text-sm rounded-xl bg-[#fff6e5] border border-[#f2d39a] text-[#6b4a12] px-3 py-2">
              <b>{zeroColors.map((c) => c.name).join(", ")}</b> {zeroColors.length === 1 ? "está" : "estão"} sem peças. Ao salvar, {zeroColors.length === 1 ? "essa cor sai" : "essas cores saem"} deste produto e não {zeroColors.length === 1 ? "aparece" : "aparecem"} na loja.
              {zeroWithPhoto.length > 0 && <> <b>Atenção:</b> {zeroWithPhoto.map((c) => c.name).join(", ")} {zeroWithPhoto.length === 1 ? "tem foto, e ela sai" : "têm fotos, e elas saem"} junto.</>}
            </p>
          )}
          {editing && <p className="text-xs text-muted">Deixe 0 no que acabou: o tamanho aparece como esgotado na loja.</p>}
        </Panel>
      )}

      {step === 4 && (
        <Panel title="Nome e preço">
          <div className="grid md:grid-cols-[minmax(0,1fr)_260px] gap-6">
            <div className="flex flex-col gap-4">
              <Field label="Nome do produto">
                <input className="input" value={info.name} placeholder="Blusa Decote Coração"
                  onChange={(e) => { set("name", e.target.value); if (!codeTouched) set("code", suggestCode(e.target.value)); }} />
              </Field>
              <Field label="Código do produto" hint={codeTaken ? undefined : codeTouched ? "Sem acento e sem espaço." : "Sugerido pelo nome. Pode trocar."}>
                <input className="input uppercase" value={info.code} onChange={(e) => { setCodeTouched(true); set("code", e.target.value.toUpperCase().replace(/\s/g, "-")); }} />
              </Field>
              {codeTaken && (
                <p role="status" className="-mt-2 rounded-xl bg-[#fff6e5] border border-[#f2d39a] text-[#6b4a12] px-3 py-2 text-sm">
                  Já existe um produto cadastrado com o código <b>{info.code.trim().toUpperCase()}</b>.
                </p>
              )}
              <div className="grid sm:grid-cols-2 gap-4">
                <Field label="Preço no cartão de crédito (R$)" hint={`Parcelado em até ${installments}x no cartão. Os juros das parcelas, quando houver, são do Mercado Pago e aparecem para a cliente na hora de pagar.`}>
                  <input className="input" inputMode="decimal" value={info.price} onChange={(e) => set("price", e.target.value)} placeholder="89,90" />
                </Field>
                <Field label="Preço no Pix (R$)" hint={pixOwn === null ? (pixDiscount > 0 ? `Vazio: ${Math.round(pixDiscount * 100)}% de desconto (${finalP > 0 ? brl(pixAuto) : "automático"}).` : "Vazio: mesmo preço do cartão.") : pixSave > 0 ? `Cliente economiza ${brl(pixSave)} no Pix (${Math.round((pixSave / finalP) * 100)}%).` : "Igual ao preço do cartão."}>
                  <input className="input" inputMode="decimal" value={info.pix_price} onChange={(e) => set("pix_price", e.target.value)} placeholder={finalP > 0 ? String(pixAuto.toFixed(2)).replace(".", ",") : "84,90"} />
                </Field>
              </div>
              <Field label="Preço promocional no cartão (R$)" hint="Opcional. Deixe vazio se não estiver em promoção. Com promoção, o Pix nunca fica mais caro que ela.">
                <input className="input sm:max-w-[calc(50%-0.5rem)]" inputMode="decimal" value={info.promo_price} onChange={(e) => set("promo_price", e.target.value)} />
              </Field>
              <div role="group" aria-labelledby="selo-label">
                <span id="selo-label" className="label">Selo na vitrine</span>
                <div className="flex flex-wrap gap-2">
                  {[["", "Nenhum"], ...Object.entries(BADGES)].map(([k, v]) => (
                    <button key={k} type="button" aria-pressed={info.badge === k} onClick={() => set("badge", k)}
                      className={`h-10 px-4 rounded-full border text-sm ${info.badge === k ? "bg-wine text-white border-wine" : "bg-white text-wine border-[#ebc9d2]"}`}>{v}</button>
                  ))}
                </div>
              </div>
            </div>
            <div>
              <span className="block text-xs text-muted mb-2">Assim vai aparecer na loja</span>
              <div className="card overflow-hidden">
                <div className="relative aspect-[4/5] bg-blush">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {cover && <img src={cover.url} alt="" className="w-full h-full object-cover" />}
                  {info.badge && <span className="absolute top-3 left-3 bg-white text-rose-dark text-[11px] font-semibold tracking-wider px-3 py-1 rounded-full uppercase">{BADGES[info.badge as Badge]}</span>}
                </div>
                <div className="p-3 flex flex-col gap-1">
                  <div className="flex gap-1.5">{(editing ? stockRows : stockRows.filter((c) => colorTotal(c) > 0)).map((c) => <span key={c.key} title={c.name} className="w-3.5 h-3.5 rounded-full ring-1 ring-inset ring-black/15" style={{ background: c.hex }} />)}</div>
                  <span className="text-[15px] text-ink">{info.name || "Nome do produto"}</span>
                  {finalP > 0 ? (
                    <>
                      <span><strong className="text-lg text-wine">{brl(pixP)}</strong> <span className="text-xs text-muted">no Pix</span></span>
                      <span className="text-xs text-muted">{promo ? <s className="mr-1">{brl(price)}</s> : null}ou {brl(finalP)} em {installments}x de {brl(finalP / installments)}</span>
                    </>
                  ) : <span className="text-xs text-muted">Digite o preço</span>}
                </div>
              </div>
            </div>
          </div>
        </Panel>
      )}

      {step === 5 && (
        <Panel title="Detalhes" subtitle="Tudo aqui é opcional, mas ajuda a vender.">
          <CopyFromProduct sources={library} onCopy={copyFrom} />
          <Fold title="Descrição" hint={info.description ? "Preenchida" : "2 a 3 linhas sobre a peça"}>
            <textarea aria-label="Descrição" className="input h-28 py-3" value={info.description} onChange={(e) => set("description", e.target.value)} placeholder="Blusa de malha com decote coração. Combina com jeans e saia." />
            <DescriptionPicks sources={library} current={info.description} onPick={(t) => set("description", t)} />
          </Fold>
          <Fold title="Tecido e cuidados" hint={info.fabric || "Ex.: 95% poliamida"}>
            <div className="grid sm:grid-cols-2 gap-4">
              <SuggestInput label="Tecido / composição" value={info.fabric} onChange={(v) => set("fabric", v)} options={used.fabric} placeholder="95% poliamida, 5% elastano" />
              <SuggestInput label="Cuidados de lavagem" value={info.care} onChange={(v) => set("care", v)} options={used.care} placeholder="Lavar à mão em água fria" />
            </div>
          </Fold>
          <Fold title="Tabela de medidas" hint="Busto, cintura, comprimento">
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
            ) : <p className="text-sm text-muted">Escolha os tamanhos na etapa Estoque.</p>}
            <p className="text-xs text-muted">Medidas da peça esticada na mesa, em cm.</p>
            <SuggestInput label="Informação da modelo" value={info.model_info} onChange={(v) => set("model_info", v)} options={used.model_info} placeholder="A modelo tem 1,68 m e veste P" />
            <span className="text-xs text-muted -mt-2">Aparece na página do produto.</span>
          </Fold>
          <Fold title="Peso e embalagem" hint="Usado no frete">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <Field label="Peso (g)"><input className="input" inputMode="numeric" value={info.weight_g} onChange={(e) => set("weight_g", e.target.value)} placeholder="150" /></Field>
              <Field label="Comprimento (cm)"><input className="input" inputMode="decimal" value={info.length_cm} onChange={(e) => set("length_cm", e.target.value)} placeholder="20" /></Field>
              <Field label="Largura (cm)"><input className="input" inputMode="decimal" value={info.width_cm} onChange={(e) => set("width_cm", e.target.value)} placeholder="15" /></Field>
              <Field label="Altura (cm)"><input className="input" inputMode="decimal" value={info.height_cm} onChange={(e) => set("height_cm", e.target.value)} placeholder="3" /></Field>
            </div>
          </Fold>
          <Fold title="Coleção" hint={info.collection || "Opcional"}>
            <SuggestInput label="Coleção" value={info.collection} onChange={(v) => set("collection", v)} options={used.collection} placeholder="Verão 2027" />
          </Fold>
          <div className="rounded-xl border border-line bg-white p-4 flex flex-col gap-3">
            <strong className="text-wine">Mostrar na loja</strong>
            {editing && (
              <label className="flex items-center gap-3 text-[15px]">
                <input type="checkbox" className="w-5 h-5 accent-[#b04f6b]" checked={info.active} onChange={(e) => set("active", e.target.checked)} />
                Mostrar este produto no site
              </label>
            )}
            <label className="flex items-center gap-3 text-[15px]">
              <input type="checkbox" className="w-5 h-5 accent-[#b04f6b]" checked={info.featured} onChange={(e) => set("featured", e.target.checked)} />
              Destacar em “Destaques DUA” na página inicial
            </label>
          </div>
        </Panel>
      )}

      <div className="fixed bottom-0 left-0 right-0 md:left-60 bg-white/95 backdrop-blur border-t border-line px-4 sm:px-8 py-3 flex flex-wrap items-center gap-3 z-20">
        {step > 1
          ? <button type="button" onClick={() => go(step - 1)} className="btn h-12 px-4 text-wine hover:bg-blush">← Voltar</button>
          : <Link href="/admin/produtos" className="btn h-12 px-4 text-wine hover:bg-blush">Cancelar</Link>}
        {msg && <p role="status" className={`text-sm flex-1 min-w-40 ${msg.type === "ok" ? "text-[#1d5b22]" : "text-red-700"}`}>{msg.text}</p>}
        <div className="ml-auto flex flex-wrap gap-2">
          {editing && step < 5 && <button type="button" onClick={() => save()} disabled={saving} className="btn-outline">{saving ? "Salvando..." : "Salvar alterações"}</button>}
          {step < 5 ? (
            <button type="button" onClick={next} className="btn-primary">Continuar →</button>
          ) : editing ? (
            <button type="button" onClick={() => save()} disabled={saving} className="btn-primary">{saving ? "Salvando..." : "Salvar alterações"}</button>
          ) : (
            <>
              <button type="button" onClick={() => save(false)} disabled={saving} className="btn-outline">Salvar rascunho</button>
              <button type="button" onClick={() => save(true)} disabled={saving} className="btn-primary">{saving ? "Salvando..." : "Publicar produto"}</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Panel({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="card p-5 sm:p-7 flex flex-col gap-5">
      <div>
        <h2 className="h-serif text-3xl text-wine">{title}</h2>
        {subtitle && <p className="text-sm text-muted mt-1">{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}

function Fold({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <details className="group rounded-xl border border-line bg-white">
      <summary className="cursor-pointer list-none px-4 py-3 flex items-center justify-between gap-3">
        <strong className="text-wine">{title}</strong>
        <span className="text-sm text-muted truncate">{hint} <span className="inline-block transition-transform group-open:rotate-90" aria-hidden>›</span></span>
      </summary>
      <div className="px-4 pb-4 flex flex-col gap-3">{children}</div>
    </details>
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
