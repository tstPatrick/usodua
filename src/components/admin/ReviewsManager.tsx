"use client";
import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Stars } from "@/components/loja/Stars";
import { avgLabel, FIT_LABEL, type Fit } from "@/lib/reviews";

type Status = "pendente" | "publicada" | "oculta";
export type AdminReview = {
  id: string; rating: number; fit: Fit | null; comment: string | null; author: string; status: Status; created_at: string;
  products: { name: string; slug: string } | null;
};
export type AdminFeedback = { id: string; order_number: number | null; author: string; rating: number | null; tags: string[]; comment: string | null; created_at: string };

const TABS: { k: Status | "loja"; label: string }[] = [
  { k: "pendente", label: "Esperando aprovação" }, { k: "publicada", label: "Publicadas" }, { k: "oculta", label: "Ocultas" }, { k: "loja", label: "Sobre a loja" },
];
const when = (d: string) => new Date(d).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", timeZone: "America/Sao_Paulo" });

export default function ReviewsManager({ reviews, feedback }: { reviews: AdminReview[]; feedback: AdminFeedback[] }) {
  const supabase = useMemo(() => createClient(), []);
  const [list, setList] = useState(reviews);
  const [tab, setTab] = useState<Status | "loja">(reviews.some((r) => r.status === "pendente") ? "pendente" : feedback.length && !reviews.length ? "loja" : "pendente");
  const [err, setErr] = useState("");
  const count = (k: Status | "loja") => (k === "loja" ? feedback.length : list.filter((r) => r.status === k).length);
  const storeAvg = useMemo(() => {
    const rated = feedback.filter((f) => f.rating);
    return rated.length ? rated.reduce((s, f) => s + (f.rating ?? 0), 0) / rated.length : 0;
  }, [feedback]);

  async function setStatus(r: AdminReview, status: Status) {
    setErr("");
    const { error } = await supabase.from("reviews").update({ status }).eq("id", r.id);
    if (error) return setErr(`Não foi possível salvar: ${error.message}`);
    setList((l) => l.map((x) => (x.id === r.id ? { ...x, status } : x)));
  }

  const shown = tab === "loja" ? [] : list.filter((r) => r.status === tab);

  return (
    <>
      <div role="tablist" aria-label="Avaliações" className="flex gap-2 overflow-x-auto pb-1">
        {TABS.map((t) => (
          <button key={t.k} role="tab" type="button" aria-selected={tab === t.k} onClick={() => setTab(t.k)}
            className={`whitespace-nowrap h-10 px-4 rounded-full border text-sm ${tab === t.k ? "bg-wine text-white border-wine" : "bg-white text-wine border-[#ebc9d2]"}`}>
            {t.label} <span className={tab === t.k ? "opacity-80" : "text-muted"}>({count(t.k)})</span>
          </button>
        ))}
      </div>
      {err && <p role="alert" className="text-sm text-red-700">{err}</p>}

      {tab !== "loja" && (
        <section className="card" aria-label={TABS.find((t) => t.k === tab)?.label}>
          {shown.length === 0 && (
            <p className="p-6 text-muted text-center">
              {tab === "pendente" ? "Nenhuma avaliação esperando. Quando uma cliente avaliar, ela aparece aqui." : "Nada por aqui."}
            </p>
          )}
          <ul>
            {shown.map((r) => (
              <li key={r.id} className="p-4 sm:p-5 border-b border-line last:border-0 flex flex-col sm:flex-row gap-3 sm:items-start">
                <div className="flex-1 min-w-0 flex flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <Stars value={r.rating} />
                    <b className="font-medium text-wine">{r.products?.name ?? "Peça excluída"}</b>
                    <span className="text-sm text-muted">{r.author} · {when(r.created_at)}{r.fit ? ` · tamanho ${FIT_LABEL[r.fit].toLowerCase()}` : ""}</span>
                  </div>
                  {r.comment ? <p className="text-[15px] whitespace-pre-line">“{r.comment}”</p> : <p className="text-sm text-muted">Sem comentário, só a nota.</p>}
                </div>
                <div className="flex gap-2 shrink-0">
                  {r.status !== "publicada" && <button type="button" className="btn-primary h-10 px-4 text-sm" onClick={() => setStatus(r, "publicada")}>Publicar</button>}
                  {r.status !== "oculta" && <button type="button" className="btn-outline h-10 px-4 text-sm" onClick={() => setStatus(r, "oculta")}>Ocultar</button>}
                  {r.status === "publicada" && r.products && <a href={`/produto/${r.products.slug}#avaliacoes`} target="_blank" className="text-sm text-rose-dark underline self-center">Ver ↗</a>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {tab === "loja" && (
        <section className="card" aria-label="Opiniões sobre a loja">
          <div className="px-5 py-3 border-b border-line text-sm text-muted flex flex-wrap items-center gap-2">
            Só você vê estas mensagens.
            {storeAvg > 0 && <span className="flex items-center gap-2">Nota média: <Stars value={storeAvg} /> <b className="text-wine">{avgLabel(storeAvg)}</b></span>}
          </div>
          {feedback.length === 0 && <p className="p-6 text-muted text-center">Ainda não chegou nenhuma opinião.</p>}
          <ul>
            {feedback.map((f) => (
              <li key={f.id} className="p-4 sm:p-5 border-b border-line last:border-0 flex flex-col gap-1.5">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  {f.rating ? <Stars value={f.rating} /> : <span className="text-sm text-muted">sem nota</span>}
                  <span className="text-sm text-muted">{f.author}{f.order_number ? ` · pedido #${f.order_number}` : ""} · {when(f.created_at)}</span>
                </div>
                {f.tags.length > 0 && <div className="flex flex-wrap gap-1.5">{f.tags.map((t) => <span key={t} className="text-xs bg-blush text-rose-dark rounded-full px-2.5 py-1">{t}</span>)}</div>}
                {f.comment && <p className="text-[15px] whitespace-pre-line">“{f.comment}”</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
