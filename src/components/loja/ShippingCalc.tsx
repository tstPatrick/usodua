"use client";
import { useState } from "react";
import { brl, onlyDigits } from "@/lib/format";
import { TruckIcon } from "./Icons";

export type Quote = { id: string; name: string; price: number; days: string };

export async function fetchQuotes(cep: string, items: { variant_id: string; quantity: number }[], subtotal: number) {
  const r = await fetch("/api/frete", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ cep, items, subtotal }) });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || "Não foi possível calcular o frete");
  return j.quotes as Quote[];
}

export default function ShippingCalc({ items, subtotal }: { items: { variant_id: string; quantity: number }[]; subtotal: number }) {
  const [cep, setCep] = useState("");
  const [quotes, setQuotes] = useState<Quote[] | null>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  async function calc(e: React.FormEvent) {
    e.preventDefault();
    setErr(""); setLoading(true);
    try { setQuotes(await fetchQuotes(onlyDigits(cep), items, subtotal)); } catch (x) { setErr((x as Error).message); setQuotes(null); }
    setLoading(false);
  }

  return (
    <div className="rounded-2xl bg-blush p-4 flex flex-col gap-3">
      <form onSubmit={calc} className="flex flex-wrap items-center gap-2">
        <label htmlFor="cep-calc" className="w-full flex items-center gap-2 text-sm text-muted">
          <TruckIcon className="w-5 h-5 text-rose shrink-0" /> Calcular frete
        </label>
        <input id="cep-calc" inputMode="numeric" placeholder="00000-000" maxLength={9} value={cep}
          onChange={(e) => setCep(onlyDigits(e.target.value).replace(/^(\d{5})(\d)/, "$1-$2"))}
          className="input h-10 bg-white min-w-0 flex-1" />
        <button className="btn-outline h-10 px-4" disabled={loading || onlyDigits(cep).length !== 8}>{loading ? "..." : "OK"}</button>
      </form>
      {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
      {!err && !quotes && <p className="text-xs text-muted">Entregamos em Salvador e região metropolitana.</p>}
      {quotes && (
        <ul className="text-sm flex flex-col gap-1">
          {quotes.map((q) => (
            <li key={q.id} className="flex justify-between gap-2"><span>{q.name} · {q.days}</span><strong className="text-wine">{q.price === 0 ? "Grátis" : brl(q.price)}</strong></li>
          ))}
        </ul>
      )}
    </div>
  );
}
