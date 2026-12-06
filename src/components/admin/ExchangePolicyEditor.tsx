"use client";
import { useState } from "react";
import type { Settings } from "@/lib/types";
import { DEFAULT_EXCHANGE_CARDS, DEFAULT_EXCHANGE_DEADLINE, DEFAULT_EXCHANGE_POLICY, renderPolicy, type ExchangeCard } from "@/lib/exchange";

type Props = { s: Settings; set: (k: keyof Settings, v: string | ExchangeCard[]) => void };

/** Configurações › Política de trocas: prazo curto + texto da página /trocas. */
export default function ExchangePolicyEditor({ s, set }: Props) {
  const [preview, setPreview] = useState(false);

  function restore() {
    if (!confirm("Trocar o texto atual pelo texto sugerido? Você ainda precisa clicar em Salvar.")) return;
    set("exchange_policy", DEFAULT_EXCHANGE_POLICY);
    set("exchange_deadline", DEFAULT_EXCHANGE_DEADLINE);
    set("exchange_cards", DEFAULT_EXCHANGE_CARDS);
  }

  const cards: ExchangeCard[] = DEFAULT_EXCHANGE_CARDS.map((d, i) => ({ value: s.exchange_cards?.[i]?.value ?? "", text: s.exchange_cards?.[i]?.text ?? (s.exchange_cards ? "" : d.text) }));
  const setCard = (i: number, k: keyof ExchangeCard, v: string) =>
    set("exchange_cards", cards.map((c, j) => (j === i ? { ...c, [k]: v } : c)).map((c, j) => (j === 0 ? { ...c, value: s.exchange_deadline ?? "" } : c)));

  return (
    <section className="card p-5 flex flex-col gap-4" aria-labelledby="pol-trocas">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="pol-trocas" className="font-semibold text-wine">Política de trocas</h2>
          <p className="text-xs text-muted">Texto da página <a href="/trocas" target="_blank" className="underline">Trocas e devoluções</a>. Os contatos acima aparecem no fim da página.</p>
        </div>
        <button type="button" className="text-sm text-rose-dark hover:underline" onClick={restore}>Restaurar texto sugerido</button>
      </div>
      <fieldset className="flex flex-col gap-3">
        <legend className="label">Quadros do topo da página</legend>
        {cards.map((c, i) => (
          <div key={i} className="grid grid-cols-1 sm:grid-cols-[180px_minmax(0,1fr)] gap-2 sm:gap-3 rounded-xl bg-blush/60 p-3">
            {i === 0 ? (
              <label><span className="text-xs text-muted">Prazo para troca</span>
                <input className="input" maxLength={40} value={s.exchange_deadline ?? ""} placeholder="7 dias úteis" onChange={(e) => set("exchange_deadline", e.target.value)} /></label>
            ) : (
              <label><span className="text-xs text-muted">Quadro {i + 1}: valor</span>
                <input className="input" maxLength={30} value={c.value} placeholder={DEFAULT_EXCHANGE_CARDS[i].value} onChange={(e) => setCard(i, "value", e.target.value)} /></label>
            )}
            <label><span className="text-xs text-muted">{i === 0 ? "Texto do quadro 1" : `Quadro ${i + 1}: texto`}</span>
              <input className="input" maxLength={90} value={c.text} placeholder={DEFAULT_EXCHANGE_CARDS[i].text} onChange={(e) => setCard(i, "text", e.target.value)} /></label>
          </div>
        ))}
        <p className="text-xs text-muted">
          O prazo para troca também aparece no rodapé, no produto, na página do pedido e na etiqueta. Se mudar, mude também no texto abaixo.
          Deixe o valor de um quadro vazio para escondê-lo. A lei garante no mínimo 7 dias para desistir e 90 dias para defeito: dá para aumentar, não diminuir.
        </p>
      </fieldset>
      <div>
        <div className="flex items-center justify-between gap-2 mb-1">
          <span className="label mb-0">Texto da página</span>
          <div role="tablist" aria-label="Modo" className="flex text-sm rounded-full border border-line overflow-hidden">
            <button type="button" role="tab" aria-selected={!preview} onClick={() => setPreview(false)} className={`px-3 py-1 ${!preview ? "bg-wine text-white" : "text-wine"}`}>Editar</button>
            <button type="button" role="tab" aria-selected={preview} onClick={() => setPreview(true)} className={`px-3 py-1 ${preview ? "bg-wine text-white" : "text-wine"}`}>Ver como fica</button>
          </div>
        </div>
        {preview ? (
          <div className="rounded-xl border border-line bg-white p-4 text-[15px] leading-relaxed max-h-[32rem] overflow-auto">{renderPolicy(s.exchange_policy ?? "")}</div>
        ) : (
          <textarea className="input h-[28rem] py-2 font-mono text-[13px] leading-relaxed" maxLength={20000}
            value={s.exchange_policy ?? ""} onChange={(e) => set("exchange_policy", e.target.value)} aria-describedby="pol-ajuda" />
        )}
        <p id="pol-ajuda" className="text-xs text-muted mt-1.5">
          Como formatar: <code>## Título</code> numa linha · <code>- item</code> para lista · <code>1. passo</code> para passos · <code>**negrito**</code> · linha em branco separa os parágrafos.
        </p>
      </div>
    </section>
  );
}
