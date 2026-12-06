"use client";
import { useEffect, useState } from "react";
import { getOrigin, saveOrigin, testCep } from "@/app/admin/(painel)/configuracoes/actions";
import { brl } from "@/lib/format";
import type { Settings } from "@/lib/types";

type Props = { s: Settings; set: (k: keyof Settings, v: string | number | boolean | null) => void };

const n = (v: unknown) => { const x = Number(String(v ?? "").replace(",", ".")); return Number.isFinite(x) ? x : 0; };
const fmtCep = (c: string) => c.replace(/\D/g, "").slice(0, 8).replace(/^(\d{5})(\d)/, "$1-$2");

/** Seção "Frete por distância" das Configurações. */
export default function DistanceShipping({ s, set }: Props) {
  const [cep, setCep] = useState("");
  const [origin, setOrigin] = useState<{ label: string | null } | null>(null);
  const [originMsg, setOriginMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [test, setTest] = useState("");
  const [testRes, setTestRes] = useState<{ ok: boolean; text: string } | null>(null);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    getOrigin().then((o) => { if (o) { setCep(fmtCep(o.cep)); setOrigin({ label: o.label }); } }).catch(() => {});
  }, []);

  const rule = { base: n(s.ship_base), perKm: n(s.ship_per_km), min: n(s.ship_min), max: s.ship_max === null || String(s.ship_max).trim() === "" ? null : n(s.ship_max) };

  async function locate() {
    setBusy(true); setOriginMsg(null);
    const r = await saveOrigin(cep);
    setBusy(false);
    if (r.ok) { setOrigin({ label: r.label }); setOriginMsg({ ok: true, text: r.precision === "cidade" ? "Salvo, mas só achamos a cidade. As distâncias vão ficar aproximadas." : "Ponto de saída salvo." }); }
    else setOriginMsg({ ok: false, text: origin ? `${r.error} O ponto de saída anterior continua valendo.` : r.error });
  }

  async function runTest() {
    setTesting(true); setTestRes(null);
    const r = await testCep(test, rule);
    setTesting(false);
    setTestRes(r.ok
      ? { ok: true, text: `${r.label}: cerca de ${r.km.toLocaleString("pt-BR")} km → frete ${brl(r.price)}${r.precision === "cidade" ? " (localizado só pela cidade)" : ""}` }
      : { ok: false, text: r.error });
  }

  return (
    <section className="card p-5 flex flex-col gap-4" aria-labelledby="frete-dist">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="frete-dist" className="font-semibold text-wine">Frete por distância</h2>
        <label className="flex items-center gap-2 text-[15px]">
          <input type="checkbox" className="w-5 h-5 accent-[#b04f6b]" checked={!!s.ship_distance} disabled={!origin}
            onChange={(e) => set("ship_distance", e.target.checked)} />
          Calcular o frete pela distância
        </label>
      </div>
      <p className="text-sm text-muted -mt-2">
        Frete = taxa base + valor por km, a partir do ponto de saída. Vale para Salvador e região metropolitana.
        Se não der para localizar o CEP da cliente, a loja cobra o frete fixo.
      </p>

      <div className="flex flex-wrap items-end gap-3">
        <label className="flex-1 min-w-[200px]">
          <span className="label">CEP de saída das encomendas</span>
          <input className="input" inputMode="numeric" value={cep} onChange={(e) => setCep(fmtCep(e.target.value))} placeholder="00000-000" />
        </label>
        <button type="button" className="btn-outline h-11" onClick={locate} disabled={busy || cep.replace(/\D/g, "").length !== 8}>
          {busy ? "Localizando…" : origin ? "Atualizar ponto de saída" : "Salvar ponto de saída"}
        </button>
      </div>
      {origin?.label && <p className="rounded-xl bg-[#e5f4e4] text-[#1d5b22] px-3 py-2 text-sm">✓ Ponto de saída: {origin.label}</p>}
      {originMsg && <p role="status" className={`text-sm ${originMsg.ok ? "text-[#1d5b22]" : "text-red-700"}`}>{originMsg.text}</p>}
      <p className="text-xs text-muted -mt-2">Só o CEP fica guardado, e ele não aparece na loja.</p>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <label><span className="label">Taxa base (R$)</span><input className="input" inputMode="decimal" value={s.ship_base} onChange={(e) => set("ship_base", e.target.value)} /></label>
        <label><span className="label">Por km (R$)</span><input className="input" inputMode="decimal" value={s.ship_per_km} onChange={(e) => set("ship_per_km", e.target.value)} /></label>
        <label><span className="label">Mínimo (R$)</span><input className="input" inputMode="decimal" value={s.ship_min} onChange={(e) => set("ship_min", e.target.value)} /></label>
        <label><span className="label">Máximo (R$)</span><input className="input" inputMode="decimal" value={s.ship_max ?? ""} placeholder="Sem limite" onChange={(e) => set("ship_max", e.target.value)} /></label>
      </div>
      <p className="rounded-xl bg-blush px-3 py-2 text-sm">
        Exemplo: 10 km = {brl(rule.base)} + {brl(rule.perKm)} × 10 = <b>{brl(Math.min(rule.max ?? Infinity, Math.max(rule.min, rule.base + rule.perKm * 10)))}</b>
      </p>

      <div className="flex flex-wrap items-end gap-3">
        <label className="flex-1 min-w-[200px]">
          <span className="label">Testar um CEP</span>
          <input className="input" inputMode="numeric" value={test} onChange={(e) => setTest(fmtCep(e.target.value))} placeholder="CEP de uma cliente" />
        </label>
        <button type="button" className="btn-outline h-11" onClick={runTest} disabled={testing || !origin || test.replace(/\D/g, "").length !== 8}>
          {testing ? "Calculando…" : "Calcular"}
        </button>
      </div>
      {testRes && <p role="status" className={`text-sm ${testRes.ok ? "text-wine" : "text-red-700"}`}>{testRes.text}</p>}
      <p className="text-xs text-muted -mt-2">O teste usa os valores digitados acima. Para valer na loja, clique em Salvar no fim da página.</p>
    </section>
  );
}
