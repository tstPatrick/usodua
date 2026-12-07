"use client";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { brl, onlyDigits } from "@/lib/format";

/* Campos do cartão do Mercado Pago (Secure Fields): cada campo é um quadro do próprio
   Mercado Pago encaixado na página. O número do cartão vai direto para ele; a loja só recebe um token. */

type Field = { mount: (id: string) => Field; unmount: () => void; on: (ev: string, cb: (e: { bin?: string }) => void) => void; update: (o: object) => void };
type PayerCost = { installments: number; installment_rate: number; installment_amount: number; total_amount: number };
type MP = {
  fields: {
    create: (type: string, opts: object) => Field;
    createCardToken: (o: { cardholderName: string; identificationType: string; identificationNumber: string }) => Promise<{ id: string }>;
  };
  getPaymentMethods: (o: { bin: string }) => Promise<{ results: { id: string; name: string; issuer?: { id: number }; settings?: { security_code?: { length?: number } }[] }[] }>;
  getInstallments: (o: { amount: string; bin: string; paymentTypeId: string }) => Promise<{ payer_costs: PayerCost[] }[]>;
};
declare global { interface Window { MercadoPago?: new (key: string, o: { locale: string }) => MP } }

let sdk: Promise<void> | null = null;
function loadSdk() {
  if (window.MercadoPago) return Promise.resolve();
  sdk ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://sdk.mercadopago.com/js/v2";
    s.onload = () => resolve();
    s.onerror = () => { sdk = null; s.remove(); reject(new Error("sdk")); };
    document.head.appendChild(s);
  });
  return sdk;
}

export type CardData = { token: string; installments: number; payment_method_id: string; issuer_id: string | null };
export type CardFieldsHandle = { tokenize: () => Promise<CardData> };

const style = { height: "100%", padding: "0 16px", fontSize: "15px", color: "#4a2a33", placeholderColor: "#b9a3aa" };
const BRAND: Record<string, string> = { visa: "Visa", master: "Mastercard", elo: "Elo", amex: "American Express", hipercard: "Hipercard" };

const CardFields = forwardRef<CardFieldsHandle, { publicKey: string; amount: number; maxInstallments: number; cpf: string }>(
  function CardFields({ publicKey, amount, maxInstallments, cpf }, ref) {
    const mp = useRef<MP | null>(null);
    const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
    const [bin, setBin] = useState("");
    const [method, setMethod] = useState<{ id: string; issuer: string | null } | null>(null);
    const [costs, setCosts] = useState<PayerCost[] | null>(null);
    const [inst, setInst] = useState(1);
    const [name, setName] = useState("");
    const [hint, setHint] = useState("");

    useEffect(() => {
      let alive = true;
      const fields: Field[] = [];
      loadSdk().then(() => {
        if (!alive || !window.MercadoPago) return;
        const m = new window.MercadoPago(publicKey, { locale: "pt-BR" });
        mp.current = m;
        const num = m.fields.create("cardNumber", { placeholder: "0000 0000 0000 0000", style }).mount("mp-card-number");
        const exp = m.fields.create("expirationDate", { placeholder: "MM/AA", style }).mount("mp-card-exp");
        const cvv = m.fields.create("securityCode", { placeholder: "123", style }).mount("mp-card-cvv");
        fields.push(num, exp, cvv);
        num.on("binChange", ({ bin: b }) => setBin(b ?? ""));
        setStatus("ready");
      }).catch(() => alive && setStatus("error"));
      return () => { alive = false; fields.forEach((f) => { try { f.unmount(); } catch {} }); mp.current = null; };
    }, [publicKey]);

    // Bandeira e banco pelo começo do número
    useEffect(() => {
      setMethod(null); setCosts(null); setHint("");
      if (bin.length < 6 || !mp.current) return;
      let alive = true;
      mp.current.getPaymentMethods({ bin }).then(({ results }) => {
        const r = results?.[0];
        if (!alive) return;
        if (!r) { setHint("Não reconhecemos este cartão. Confira o número."); return; }
        setMethod({ id: r.id, issuer: r.issuer?.id ? String(r.issuer.id) : null });
      }).catch(() => alive && setHint("Não reconhecemos este cartão. Confira o número."));
      return () => { alive = false; };
    }, [bin]);

    // Parcelas para o valor do pedido
    useEffect(() => {
      if (!method || !mp.current || !(amount > 0)) return;
      let alive = true;
      mp.current.getInstallments({ amount: amount.toFixed(2), bin, paymentTypeId: "credit_card" }).then((r) => {
        if (!alive) return;
        const list = (r?.[0]?.payer_costs ?? []).filter((c) => c.installments <= maxInstallments);
        setCosts(list);
        setInst((cur) => (list.some((c) => c.installments === cur) ? cur : 1));
      }).catch(() => alive && setCosts([]));
      return () => { alive = false; };
    }, [method, amount, bin, maxInstallments]);

    useImperativeHandle(ref, () => ({
      async tokenize() {
        if (!mp.current || status !== "ready") throw new Error("O formulário do cartão ainda está carregando. Aguarde um instante.");
        if (!method) throw new Error("Confira o número do cartão.");
        if (name.trim().split(/\s+/).length < 2) throw new Error("Escreva o nome como está impresso no cartão.");
        if (onlyDigits(cpf).length !== 11) throw new Error("Preencha o CPF em Seus dados.");
        let t: { id: string };
        try {
          t = await mp.current.fields.createCardToken({ cardholderName: name.trim(), identificationType: "CPF", identificationNumber: onlyDigits(cpf) });
        } catch {
          throw new Error("Confira o número, a validade e o código do cartão.");
        }
        return { token: t.id, installments: inst, payment_method_id: method.id, issuer_id: method.issuer };
      },
    }), [status, method, name, cpf, inst]);

    if (status === "error") {
      return <p role="alert" className="text-sm text-red-700">Não foi possível carregar o formulário do cartão. Verifique sua internet e recarregue a página, ou pague com Pix.</p>;
    }

    const frame = "input p-0 overflow-hidden";
    const label = (c: PayerCost) => c.installments === 1 ? `1x de ${brl(c.installment_amount)} (à vista)` : c.installment_rate === 0
      ? `${c.installments}x de ${brl(c.installment_amount)} sem juros`
      : `${c.installments}x de ${brl(c.installment_amount)} (total ${brl(c.total_amount)})`;

    return (
      <div className="grid grid-cols-2 gap-3" aria-busy={status === "loading"}>
        <div className="col-span-2">
          <span className="label flex justify-between" id="mp-card-number-l">Número do cartão {method && <span className="text-xs text-muted font-normal">{BRAND[method.id] ?? method.id}</span>}</span>
          <div id="mp-card-number" aria-labelledby="mp-card-number-l" className={frame} />
          {hint && <span role="alert" className="block text-xs text-red-700 mt-1">{hint}</span>}
        </div>
        <label className="col-span-2"><span className="label">Nome impresso no cartão</span>
          <input className="input uppercase" autoComplete="cc-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Como está no cartão" /></label>
        <div><span className="label" id="mp-card-exp-l">Validade</span><div id="mp-card-exp" aria-labelledby="mp-card-exp-l" className={frame} /></div>
        <div><span className="label" id="mp-card-cvv-l">Código (CVV)</span><div id="mp-card-cvv" aria-labelledby="mp-card-cvv-l" className={frame} /></div>
        <label className="col-span-2"><span className="label">Parcelas</span>
          <select className="input" value={inst} onChange={(e) => setInst(Number(e.target.value))} disabled={!costs?.length}>
            {!costs?.length && <option value={1}>{method ? "Carregando parcelas…" : "Digite o número do cartão"}</option>}
            {costs?.map((c) => <option key={c.installments} value={c.installments}>{label(c)}</option>)}
          </select></label>
        {status === "loading" && <p className="col-span-2 text-xs text-muted">Carregando o formulário seguro…</p>}
      </div>
    );
  },
);
export default CardFields;
