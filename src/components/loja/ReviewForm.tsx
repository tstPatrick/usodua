"use client";
import Image from "next/image";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { FIT_LABEL, STORE_TAGS, type Fit, type ReviewItem } from "@/lib/reviews";

type ItemState = { rating: number; fit: Fit | null; comment: string };

function StarInput({ value, onChange, label, big }: { value: number; onChange: (n: number) => void; label: string; big?: boolean }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} estrela${n > 1 ? "s" : ""}`}
          onClick={() => onChange(value === n ? 0 : n)}
          className={`${big ? "w-11 h-11 text-[32px]" : "w-10 h-10 text-[28px]"} leading-none grid place-items-center rounded-lg transition-transform active:scale-90 ${n <= value ? "text-[#d99a00]" : "text-[#ead9c4] hover:text-[#e8c57a]"}`}>★</button>
      ))}
    </div>
  );
}

function Chip({ on, children, onClick }: { on: boolean; children: React.ReactNode; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
      className={`h-9 px-3.5 rounded-full border text-sm ${on ? "bg-rose border-rose text-white" : "bg-white border-[#ebc9d2] text-rose-dark hover:bg-blush"}`}>{children}</button>
  );
}

/** Página do pedido entregue: estrelas de cada peça (vão para a loja depois de aprovadas) e opinião sobre a loja (só o painel vê). */
export default function ReviewForm({ orderId, token, items, firstName }: { orderId: string; token: string; items: ReviewItem[]; firstName: string }) {
  const [state, setState] = useState<Record<string, ItemState>>(() => Object.fromEntries(items.map((i) => [i.product_id, { rating: 0, fit: null, comment: "" }])));
  const [store, setStore] = useState<{ rating: number; tags: string[]; comment: string }>({ rating: 0, tags: [], comment: "" });
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);
  const setItem = (id: string, patch: Partial<ItemState>) => setState((s) => ({ ...s, [id]: { ...s[id], ...patch } }));

  async function send() {
    setErr("");
    const reviews = items.filter((i) => state[i.product_id].rating > 0)
      .map((i) => ({ product_id: i.product_id, rating: state[i.product_id].rating, fit: state[i.product_id].fit, comment: state[i.product_id].comment }));
    const hasStore = store.rating > 0 || store.tags.length > 0 || store.comment.trim() !== "";
    if (!reviews.length && !hasStore) return setErr("Dê pelo menos uma nota com as estrelas.");
    setSending(true);
    const { error } = await createClient().rpc("submit_order_review", {
      p_id: orderId, p_token: token, p_reviews: reviews,
      p_feedback: hasStore ? { rating: store.rating || null, tags: store.tags, comment: store.comment } : {},
    });
    setSending(false);
    if (error) {
      if (error.message.includes("ja enviada")) return setDone(true);
      return setErr("Não foi possível enviar agora. Tente de novo em instantes.");
    }
    setDone(true);
  }

  if (done) {
    return (
      <section aria-live="polite" className="card p-5 sm:p-6 mb-6 text-center flex flex-col items-center gap-2">
        <span className="text-[32px] leading-none text-[#d99a00]" aria-hidden>★</span>
        <h2 className="h-serif text-3xl">Obrigada, {firstName}!</h2>
        <p className="text-muted max-w-sm">Sua opinião chegou para a gente. Ela ajuda outras clientes e ajuda a DUA a melhorar.</p>
      </section>
    );
  }

  return (
    <section aria-labelledby="avaliar" className="card p-5 sm:p-6 mb-6 flex flex-col gap-5">
      <div>
        <h2 id="avaliar" className="h-serif text-3xl">Conta pra gente o que achou</h2>
        <p className="text-sm text-muted mt-1">Leva menos de um minuto. Responda só o que quiser.</p>
      </div>

      {items.map((i) => {
        const st = state[i.product_id];
        return (
          <div key={i.product_id} className="flex flex-col gap-3 pb-5 border-b border-line">
            <div className="flex items-center gap-3">
              <span className="relative w-14 h-16 rounded-lg overflow-hidden bg-blush shrink-0">{i.image_url && <Image src={i.image_url} alt="" fill sizes="56px" className="object-cover" />}</span>
              <span className="min-w-0"><b className="block font-medium text-wine">{i.name}</b><span className="text-sm text-muted">{i.color} · {i.size}</span></span>
            </div>
            <StarInput value={st.rating} onChange={(n) => setItem(i.product_id, { rating: n })} label={`Nota para ${i.name}`} />
            {st.rating > 0 && (
              <>
                <div className="flex flex-col gap-1.5">
                  <span className="text-sm text-muted">O tamanho ficou</span>
                  <div className="flex flex-wrap gap-2">
                    {(Object.keys(FIT_LABEL) as Fit[]).map((f) => <Chip key={f} on={st.fit === f} onClick={() => setItem(i.product_id, { fit: st.fit === f ? null : f })}>{FIT_LABEL[f]}</Chip>)}
                  </div>
                </div>
                <label className="flex flex-col gap-1.5"><span className="text-sm text-muted">Conte o que achou da peça (opcional)</span>
                  <textarea className="input h-20 py-2" maxLength={1000} value={st.comment} onChange={(e) => setItem(i.product_id, { comment: e.target.value })} /></label>
                <p className="text-xs text-muted -mt-1">Sua avaliação da peça pode aparecer na loja com seu primeiro nome.</p>
              </>
            )}
          </div>
        );
      })}

      <div className="flex flex-col gap-3">
        <b className="font-medium text-wine">E como foi comprar na DUA?</b>
        <StarInput big value={store.rating} onChange={(n) => setStore((s) => ({ ...s, rating: n }))} label="Nota para a loja" />
        <div className="flex flex-col gap-1.5">
          <span className="text-sm text-muted">O que mais gostou?</span>
          <div className="flex flex-wrap gap-2">
            {STORE_TAGS.map((t) => <Chip key={t} on={store.tags.includes(t)} onClick={() => setStore((s) => ({ ...s, tags: s.tags.includes(t) ? s.tags.filter((x) => x !== t) : [...s.tags, t] }))}>{t}</Chip>)}
          </div>
        </div>
        <label className="flex flex-col gap-1.5"><span className="text-sm text-muted">Quer deixar uma sugestão? (opcional, só a loja vê)</span>
          <textarea className="input h-20 py-2" maxLength={1500} value={store.comment} onChange={(e) => setStore((s) => ({ ...s, comment: e.target.value }))} /></label>
      </div>

      {err && <p role="alert" className="text-sm text-red-700 bg-red-50 rounded-xl p-3">{err}</p>}
      <button type="button" className="btn-primary h-12" onClick={send} disabled={sending}>{sending ? "Enviando…" : "Enviar"}</button>
    </section>
  );
}
