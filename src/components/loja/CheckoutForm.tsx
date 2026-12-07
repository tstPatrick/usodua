"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useCart } from "./CartProvider";
import { fetchQuotes, type Quote } from "./ShippingCalc";
import { LockIcon } from "./Icons";
import { brl, onlyDigits } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import { placeOrder, type CheckoutInput } from "@/app/(loja)/checkout/actions";
import CardFields, { type CardFieldsHandle } from "./CardFields";
import BankChallenge from "./BankChallenge";

type Method = "pix" | "cartao";

const maskCpf = (v: string) => onlyDigits(v).slice(0, 11).replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2");
const maskPhone = (v: string) => onlyDigits(v).slice(0, 11).replace(/^(\d{2})(\d)/, "($1) $2").replace(/(\d{5})(\d{1,4})$/, "$1-$2");
const maskCep = (v: string) => onlyDigits(v).slice(0, 8).replace(/^(\d{5})(\d)/, "$1-$2");

export default function CheckoutForm({ pixDiscount, installments, mpPublicKey }: { pixDiscount: number; installments: number; mpPublicKey: string | null }) {
  const cart = useCart();
  const [f, setF] = useState({ customer_name: "", customer_email: "", customer_phone: "", customer_cpf: "", cep: "", street: "", street_number: "", complement: "", district: "", city: "", state: "" });
  const [method, setMethod] = useState<Method>("pix");
  const [quotes, setQuotes] = useState<Quote[] | null>(null);
  const [shipId, setShipId] = useState("");
  const [shipErr, setShipErr] = useState("");
  const [coupon, setCoupon] = useState("");
  const [couponApplied, setCouponApplied] = useState<{ code: string; value: number } | null>(null);
  const [couponMsg, setCouponMsg] = useState("");
  const [err, setErr] = useState("");
  const [sending, setSending] = useState(false);
  const cardRef = useRef<CardFieldsHandle>(null);
  const [challenge, setChallenge] = useState<{ url: string; creq: string; next: string } | null>(null);
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));

  const items = useMemo(() => cart.items.map((i) => ({ variant_id: i.variant_id, quantity: i.quantity })), [cart.items]);
  const cepDigits = onlyDigits(f.cep);

  // endereço pelo CEP (ViaCEP) + cotação de frete
  useEffect(() => {
    if (cepDigits.length !== 8 || !items.length) { setQuotes(null); return; }
    let alive = true;
    fetch(`https://viacep.com.br/ws/${cepDigits}/json/`).then((r) => r.json()).then((d) => {
      if (!alive || d.erro) return;
      // CEP novo: troca o endereço pelo do CEP (mantém o que foi digitado se o CEP for da mesma cidade e não tiver rua)
      setF((s) => {
        const sameCity = s.city === d.localidade;
        return { ...s, street: d.logradouro || (sameCity ? s.street : ""), district: d.bairro || (sameCity ? s.district : ""), city: d.localidade || s.city, state: d.uf || s.state };
      });
    }).catch(() => {});
    setShipErr(""); setErr("");
    fetchQuotes(cepDigits, items, 0).then((q) => { if (!alive) return; setQuotes(q); setShipId((cur) => (q.some((x) => x.id === cur) ? cur : q[0]?.id ?? "")); })
      .catch((e) => { if (alive) { setQuotes(null); setShipErr(e.message); } });
    return () => { alive = false; };
  }, [cepDigits, items]);

  const discount = couponApplied?.value ?? 0;
  const ship = quotes?.find((q) => q.id === shipId);
  const base = cart.subtotal - discount;
  const pixDiff = cart.subtotal - cart.pixSubtotal(pixDiscount);
  const pixAvail = cart.subtotal > 0 ? Math.round(pixDiff * (base / cart.subtotal) * 100) / 100 : 0;
  const pixOff = method === "pix" ? pixAvail : 0;
  const total = base - pixOff + (ship?.price ?? 0);

  async function applyCoupon() {
    setCouponMsg("");
    const { data } = await createClient().rpc("coupon_discount", { p_code: coupon, p_subtotal: cart.subtotal });
    if (data === null || data === undefined) { setCouponApplied(null); setCouponMsg("Cupom inválido, expirado ou abaixo do valor mínimo."); return; }
    setCouponApplied({ code: coupon.toUpperCase(), value: Number(data) });
    setCouponMsg(`Cupom aplicado: − ${brl(Number(data))}`);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    if (!ship) return setErr("Informe o CEP e escolha a entrega.");
    setSending(true);
    const input: CheckoutInput = { ...f, payment_method: method, shipping_id: ship.id, coupon_code: couponApplied?.code ?? "", items };
    if (method === "cartao" && mpPublicKey) {
      try { input.card = await cardRef.current!.tokenize(); }
      catch (e) { setErr((e as Error).message); setSending(false); return; }
    }
    const r = await placeOrder(input);
    if (r.error) { setErr(r.error); setSending(false); return; }
    cart.clear();
    if (r.challenge) { setChallenge({ ...r.challenge, next: r.redirect! }); return; }
    window.location.href = r.redirect!;
  }

  if (!cart.ready) return <div className="min-h-[50vh]" />;
  if (!cart.items.length) {
    return (
      <div className="card p-10 text-center flex flex-col items-center gap-4">
        <h1 className="h-serif text-4xl">Sua sacola está vazia</h1>
        <Link href="/categoria/todos" className="btn-primary">Ver produtos</Link>
      </div>
    );
  }

  const methods: { id: Method; title: string; sub: string }[] = [
    { id: "pix", title: "Pix", sub: pixAvail > 0 ? `Economize ${brl(pixAvail)} · aprovação na hora` : "Aprovação na hora" },
    { id: "cartao", title: "Cartão de crédito", sub: `Em até ${installments}x · Visa, Mastercard, Elo, Amex e Hipercard` },
  ];

  return (
    <form onSubmit={submit} className="grid lg:grid-cols-[1fr_400px] gap-8 items-start">
      <div className="flex flex-col gap-6">
        <h1 className="h-serif text-4xl sm:text-5xl">Finalizar compra</h1>
        <fieldset className="card p-5 sm:p-6 grid sm:grid-cols-2 gap-4">
          <legend className="sr-only">Seus dados</legend>
          <h2 className="sm:col-span-2 font-semibold text-wine text-lg">1. Seus dados</h2>
          <label className="sm:col-span-2"><span className="label">Nome completo</span><input required autoComplete="name" className="input" value={f.customer_name} onChange={(e) => set("customer_name", e.target.value)} /></label>
          <label><span className="label">E-mail</span><input required type="email" autoComplete="email" className="input" value={f.customer_email} onChange={(e) => set("customer_email", e.target.value)} /></label>
          <label><span className="label">WhatsApp / telefone</span><input required inputMode="tel" autoComplete="tel" className="input" value={f.customer_phone} onChange={(e) => set("customer_phone", maskPhone(e.target.value))} placeholder="(11) 99999-9999" /></label>
          <div><label><span className="label">CPF</span><input required inputMode="numeric" className="input" aria-describedby="cpf-hint" value={f.customer_cpf} onChange={(e) => set("customer_cpf", maskCpf(e.target.value))} placeholder="000.000.000-00" /></label>
            <span id="cpf-hint" className="block text-xs text-muted mt-1">Necessário para a nota fiscal e o pagamento.</span></div>
        </fieldset>

        <fieldset className="card p-5 sm:p-6 grid grid-cols-6 gap-4">
          <legend className="sr-only">Entrega</legend>
          <h2 className="col-span-6 font-semibold text-wine text-lg">2. Entrega</h2>
          <p className="col-span-6 -mt-2 text-sm text-muted">Entregamos em Salvador e região metropolitana.</p>
          <label className="col-span-3 sm:col-span-2"><span className="label">CEP</span><input required inputMode="numeric" autoComplete="postal-code" className="input" value={f.cep} onChange={(e) => set("cep", maskCep(e.target.value))} placeholder="00000-000" /></label>
          <a href="https://buscacepinter.correios.com.br/" target="_blank" className="col-span-3 sm:col-span-4 self-center text-sm text-rose-dark underline mt-6">Não sei meu CEP</a>
          <label className="col-span-6 sm:col-span-4"><span className="label">Rua</span><input required autoComplete="address-line1" className="input" value={f.street} onChange={(e) => set("street", e.target.value)} /></label>
          <label className="col-span-2"><span className="label">Número</span><input required className="input" value={f.street_number} onChange={(e) => set("street_number", e.target.value)} /></label>
          <label className="col-span-4 sm:col-span-3"><span className="label">Complemento</span><input className="input" value={f.complement} onChange={(e) => set("complement", e.target.value)} placeholder="Apto, bloco (opcional)" /></label>
          <label className="col-span-6 sm:col-span-3"><span className="label">Bairro</span><input required className="input" value={f.district} onChange={(e) => set("district", e.target.value)} /></label>
          <label className="col-span-4"><span className="label">Cidade</span><input required className="input" value={f.city} onChange={(e) => set("city", e.target.value)} /></label>
          <label className="col-span-2"><span className="label">UF</span><input required maxLength={2} className="input uppercase" value={f.state} onChange={(e) => set("state", e.target.value.toUpperCase())} /></label>
          <div className="col-span-6" role="radiogroup" aria-label="Forma de entrega">
            {shipErr && <p role="alert" className="text-sm text-red-700">{shipErr}</p>}
            {!quotes && !shipErr && <p className="text-sm text-muted">Digite o CEP para ver as opções de entrega.</p>}
            <div className="flex flex-col gap-2">
              {quotes?.map((q) => (
                <label key={q.id} className={`flex items-center gap-3 rounded-xl border p-3 cursor-pointer ${shipId === q.id ? "border-rose bg-blush" : "border-line bg-white"}`}>
                  <input type="radio" name="ship" className="w-5 h-5 accent-[#b04f6b]" checked={shipId === q.id} onChange={() => setShipId(q.id)} />
                  <span className="flex-1"><strong className="font-medium text-wine">{q.name}</strong><span className="block text-sm text-muted">{q.days}</span></span>
                  <strong className="text-wine">{q.price === 0 ? "Grátis" : brl(q.price)}</strong>
                </label>
              ))}
            </div>
          </div>
        </fieldset>

        <fieldset className="card p-5 sm:p-6 flex flex-col gap-3">
          <legend className="sr-only">Pagamento</legend>
          <h2 className="font-semibold text-wine text-lg">3. Pagamento</h2>
          {methods.map((m) => (
            <div key={m.id} className={`rounded-xl border ${method === m.id ? "border-rose bg-blush" : "border-line bg-white"}`}>
              <label className="flex items-center gap-3 p-4 cursor-pointer">
                <input type="radio" name="pay" className="w-5 h-5 accent-[#b04f6b]" checked={method === m.id} onChange={() => setMethod(m.id)} />
                <span className="flex-1"><strong className="font-semibold text-wine">{m.title}</strong><span className="block text-sm text-muted">{m.sub}</span></span>
              </label>
              {m.id === "cartao" && method === "cartao" && mpPublicKey && (
                <div className="px-4 pb-4">
                  <CardFields ref={cardRef} publicKey={mpPublicKey} amount={total} maxInstallments={installments} cpf={f.customer_cpf} />
                </div>
              )}
            </div>
          ))}
          <p className="text-xs text-muted flex items-start gap-1.5"><LockIcon className="w-4 h-4 text-rose shrink-0" />
            {method === "cartao" ? "Pagamento processado com segurança pelo Mercado Pago. Os dados do cartão vão direto para ele: a DUA não vê nem guarda o seu cartão." : "Pagamento processado com segurança pelo Mercado Pago."}</p>
        </fieldset>
      </div>

      <aside className="card p-5 sm:p-6 flex flex-col gap-4 lg:sticky lg:top-24">
        <h2 className="font-semibold text-wine text-lg">Resumo do pedido</h2>
        <ul className="flex flex-col gap-3 max-h-64 overflow-y-auto">
          {cart.items.map((i) => (
            <li key={i.variant_id} className="flex gap-3 items-center">
              <span className="relative w-12 h-14 rounded-lg overflow-hidden bg-blush shrink-0">{i.image && <Image src={i.image} alt="" fill sizes="48px" className="object-cover" />}</span>
              <span className="flex-1 text-sm">{i.name}<span className="block text-xs text-muted">{i.color} · {i.size} · {i.quantity}x</span></span>
              <span className="text-sm font-medium">{brl(i.price * i.quantity)}</span>
            </li>
          ))}
        </ul>
        <div className="flex gap-2">
          <label htmlFor="cupom" className="sr-only">Cupom de desconto</label>
          <input id="cupom" className="input h-11 uppercase" placeholder="Cupom de desconto" value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} />
          <button type="button" onClick={applyCoupon} disabled={!coupon} className="btn-dark h-11 px-5">Aplicar</button>
        </div>
        {couponMsg && <p role="status" className={`text-sm -mt-2 ${couponApplied ? "text-[#1d5b22]" : "text-red-700"}`}>{couponMsg}</p>}
        <dl className="flex flex-col gap-2 text-[15px] border-t border-line pt-3">
          <div className="flex justify-between"><dt>Subtotal</dt><dd>{brl(cart.subtotal)}</dd></div>
          {discount > 0 && <div className="flex justify-between text-rose-dark"><dt>Cupom {couponApplied?.code}</dt><dd>− {brl(discount)}</dd></div>}
          {pixOff > 0 && <div className="flex justify-between text-rose-dark"><dt>Desconto Pix</dt><dd>− {brl(pixOff)}</dd></div>}
          <div className="flex justify-between"><dt>Frete</dt><dd>{ship ? (ship.price === 0 ? "Grátis" : brl(ship.price)) : "Informe o CEP"}</dd></div>
          <div className="flex justify-between items-baseline border-t border-line pt-3"><dt className="font-semibold text-wine text-lg">Total</dt><dd className="font-semibold text-wine text-2xl">{brl(total)}</dd></div>
        </dl>
        {err && <p role="alert" className="text-sm text-red-700 bg-red-50 rounded-xl p-3">{err}</p>}
        <button className="btn-primary h-14 text-lg" disabled={sending}>
          <LockIcon className="w-5 h-5" />
          {sending ? "Processando..." : method === "pix" ? "Gerar Pix" : `Pagar ${brl(total)}`}
        </button>
        <p className="text-xs text-center text-muted">Ao finalizar, você concorda com a <a href="/trocas" target="_blank" className="underline hover:text-rose">política de trocas</a> da loja.</p>
      </aside>
      {challenge && <BankChallenge url={challenge.url} creq={challenge.creq} next={challenge.next} />}
    </form>
  );
}
