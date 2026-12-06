"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { resizeImage } from "@/lib/image";
import type { HeroImage } from "@/lib/types";

export const MAX_HERO = 6;

type Props = { images: HeroImage[]; onChange: (next: HeroImage[]) => void };

/** Configurações › Página inicial: as fotos do banner, na ordem em que passam. */
export default function HeroImagesEditor({ images, onChange }: Props) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const left = MAX_HERO - images.length;

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    const list = [...files].slice(0, left);
    if (!list.length) return setMsg({ ok: false, text: `O banner aceita até ${MAX_HERO} fotos. Remova uma para adicionar outra.` });
    setBusy(true); setMsg(null);
    const supabase = createClient();
    const added: HeroImage[] = [];
    for (const [k, file] of list.entries()) {
      try {
        const blob = await resizeImage(file, 2000);
        const path = `banner/${Date.now()}-${k}.webp`;
        const { error } = await supabase.storage.from("produtos").upload(path, blob, { contentType: "image/webp" });
        if (error) throw error;
        added.push({ url: supabase.storage.from("produtos").getPublicUrl(path).data.publicUrl, path });
      } catch (e) {
        setMsg({ ok: false, text: `Não foi possível enviar "${file.name}": ${(e as Error).message}` });
      }
    }
    setBusy(false);
    if (added.length) {
      onChange([...images, ...added]);
      setMsg({ ok: true, text: `${added.length === 1 ? "Foto enviada" : `${added.length} fotos enviadas`}. Clique em Salvar para aparecer na loja.` });
    }
    if (files.length > list.length) setMsg({ ok: false, text: `Só cabem mais ${left} foto${left === 1 ? "" : "s"} (máximo ${MAX_HERO}).` });
  }

  function move(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= images.length) return;
    const next = [...images];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  }

  return (
    <div className="flex flex-col gap-2" aria-labelledby="fotos-banner">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span id="fotos-banner" className="label mb-0">Fotos do banner</span>
        <span className="text-xs text-muted">{images.length} de {MAX_HERO} · passam sozinhas a cada 5 segundos, nesta ordem</span>
      </div>
      {images.length === 0 && <p className="text-sm text-muted rounded-xl bg-blush/60 p-3">Nenhuma foto ainda. A loja mostra a foto padrão até você adicionar uma.</p>}
      <ul className="flex flex-col">
        {images.map((img, i) => (
          <li key={img.url} className="flex items-center gap-3 py-2 border-b border-line last:border-0">
            <div className="flex flex-col">
              <button type="button" aria-label={`Subir a foto ${i + 1}`} disabled={i === 0} onClick={() => move(i, -1)} className="w-8 h-6 text-xs text-wine disabled:opacity-25">▲</button>
              <button type="button" aria-label={`Descer a foto ${i + 1}`} disabled={i === images.length - 1} onClick={() => move(i, 1)} className="w-8 h-6 text-xs text-wine disabled:opacity-25">▼</button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={img.url} alt={`Foto ${i + 1} do banner`} className="w-24 h-16 sm:w-28 sm:h-[72px] object-cover object-top rounded-lg bg-blush shrink-0" />
            <span className="flex-1 text-sm">Foto {i + 1}{i === 0 && <span className="block text-xs text-muted">aparece primeiro</span>}</span>
            <button type="button" className="text-sm text-red-700 hover:underline" onClick={() => onChange(images.filter((_, k) => k !== i))}>Remover</button>
          </li>
        ))}
      </ul>
      <label className={`rounded-xl border-[1.5px] border-dashed border-[#e7a2b3] text-center py-3 font-semibold text-rose-dark ${left > 0 && !busy ? "cursor-pointer hover:bg-blush/60" : "opacity-50"}`}>
        {busy ? "Enviando…" : left > 0 ? "+ Adicionar foto" : `Máximo de ${MAX_HERO} fotos`}
        <input type="file" accept="image/*" multiple className="sr-only" disabled={busy || left <= 0} onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />
      </label>
      <p className="text-xs text-muted">Dica: fotos em pé (retrato) com a modelo no centro ficam melhores. Dá para escolher várias de uma vez.</p>
      {msg && <p role="status" className={`text-sm ${msg.ok ? "text-[#1d5b22]" : "text-red-700"}`}>{msg.text}</p>}
    </div>
  );
}
