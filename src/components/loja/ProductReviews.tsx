import { avgLabel, FIT_SUMMARY, summarize, type PublicReview } from "@/lib/reviews";
import { Stars } from "./Stars";

const date = (d: string) => new Date(d).toLocaleDateString("pt-BR", { month: "short", year: "numeric", timeZone: "America/Sao_Paulo" });

/** Avaliações aprovadas da peça. Sem nenhuma, a seção não aparece. */
export default function ProductReviews({ reviews }: { reviews: PublicReview[] }) {
  if (!reviews.length) return null;
  const sum = summarize(reviews);
  const shown = reviews.slice(0, 12);
  return (
    <section id="avaliacoes" aria-labelledby="avaliacoes-t" className="mt-14 scroll-mt-24">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 mb-5">
        <h2 id="avaliacoes-t" className="h-serif text-3xl">O que as clientes dizem</h2>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Stars value={sum.avg} className="text-xl" />
          <span className="font-semibold text-wine">{avgLabel(sum.avg)}</span>
          <span className="text-sm text-muted">· {sum.count} {sum.count === 1 ? "avaliação" : "avaliações"}</span>
          {sum.fit && <span className="text-sm bg-blush text-rose-dark font-medium rounded-full px-3 py-1">Tamanho: {FIT_SUMMARY[sum.fit]}</span>}
        </div>
      </div>
      <ul className="grid sm:grid-cols-2 gap-3">
        {shown.map((r) => (
          <li key={r.id} className="card p-4 flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <Stars value={r.rating} className="text-sm" />
              <span className="text-xs text-muted">{date(r.created_at)}</span>
            </div>
            {r.comment && <p className="text-[15px] leading-relaxed whitespace-pre-line">{r.comment}</p>}
            <p className="text-sm text-muted"><b className="font-medium text-wine">{r.author}</b> · compra verificada{r.fit ? ` · tamanho ${r.fit}` : ""}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
