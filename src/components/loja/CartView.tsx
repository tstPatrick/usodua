"use client";
import Image from "next/image";
import Link from "next/link";
import { useCart } from "./CartProvider";
import ShippingCalc from "./ShippingCalc";
import { ArrowIcon, LockIcon } from "./Icons";
import { brl } from "@/lib/format";

export default function CartView({ pixDiscount, freeMin, installments }: { pixDiscount: number; freeMin: number; installments: number }) {
  const { items, subtotal, pixSubtotal, setQty, remove, ready } = useCart();
  if (!ready) return <div className="min-h-[40vh]" />;
  if (!items.length) {
    return (
      <div className="card p-10 text-center flex flex-col items-center gap-4">
        <h1 className="h-serif text-4xl">Sua sacola está vazia</h1>
        <p className="text-muted">Que tal dar uma olhada nas novidades?</p>
        <Link href="/categoria/todos" className="btn-primary">Ver produtos</Link>
      </div>
    );
  }
  const missing = Math.max(0, freeMin - subtotal);

  return (
    <div className="grid lg:grid-cols-[1fr_380px] gap-8 items-start">
      <section aria-labelledby="t">
        <h1 id="t" className="h-serif text-4xl sm:text-5xl mb-4">Minha sacola</h1>
        <div className="mb-4">
          <p className="text-sm text-muted mb-2">
            {missing > 0 ? <>Faltam <strong className="text-wine">{brl(missing)}</strong> para o <strong className="text-wine">frete grátis</strong></> : <strong className="text-wine">Você ganhou frete grátis!</strong>}
          </p>
          <div className="h-1.5 rounded-full bg-blush-2 overflow-hidden"><div className="h-full bg-rose rounded-full" style={{ width: `${Math.min(100, (subtotal / freeMin) * 100)}%` }} /></div>
        </div>
        <ul className="divide-y divide-line border-y border-line">
          {items.map((i) => (
            <li key={i.variant_id} className="flex gap-4 py-4">
              <Link href={`/produto/${i.slug}`} className="relative w-24 h-28 shrink-0 rounded-2xl overflow-hidden bg-blush">
                {i.image && <Image src={i.image} alt={i.name} fill sizes="96px" className="object-cover" />}
              </Link>
              <div className="flex-1 min-w-0 flex flex-col gap-1">
                <div className="flex justify-between gap-3">
                  <Link href={`/produto/${i.slug}`} className="font-medium text-ink hover:text-rose">{i.name}</Link>
                  <button onClick={() => remove(i.variant_id)} className="text-sm text-rose-dark hover:underline shrink-0 h-8">Remover</button>
                </div>
                <span className="text-sm text-muted">{i.color} · {i.size}</span>
                <div className="mt-auto flex items-center justify-between">
                  <div className="flex items-center border border-[#ebc9d2] rounded-full h-10 bg-white">
                    <button aria-label="Diminuir" onClick={() => setQty(i.variant_id, i.quantity - 1)} className="w-10 h-10 text-rose-dark text-lg">−</button>
                    <span className="w-6 text-center font-medium">{i.quantity}</span>
                    <button aria-label="Aumentar" onClick={() => setQty(i.variant_id, i.quantity + 1)} disabled={i.quantity >= i.max} className="w-10 h-10 text-rose-dark text-lg disabled:opacity-30">+</button>
                  </div>
                  <strong className="text-wine">{brl(i.price * i.quantity)}</strong>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>
      <aside className="card p-5 sm:p-6 flex flex-col gap-4 lg:sticky lg:top-24">
        <h2 className="font-semibold text-wine text-lg">Resumo</h2>
        <ShippingCalc items={items.map((i) => ({ variant_id: i.variant_id, quantity: i.quantity }))} subtotal={subtotal} />
        <dl className="flex flex-col gap-2 text-[15px]">
          <div className="flex justify-between"><dt>Subtotal</dt><dd>{brl(subtotal)}</dd></div>
          <div className="flex justify-between items-baseline border-t border-line pt-3"><dt className="font-semibold text-wine text-lg">Total</dt><dd className="font-semibold text-wine text-2xl">{brl(subtotal)}</dd></div>
          <dd className="text-sm text-muted text-right -mt-1">ou {brl(pixSubtotal(pixDiscount))} no Pix · {installments}x de {brl(subtotal / installments)}</dd>
        </dl>
        <p className="text-xs text-muted -mt-2">Frete e cupom são aplicados no próximo passo.</p>
        <Link href="/checkout" className="btn-primary h-14 text-lg">Finalizar compra <ArrowIcon /></Link>
        <span className="flex justify-center items-center gap-2 text-sm text-muted"><LockIcon className="w-4 h-4 text-rose" /> Compra 100% segura</span>
      </aside>
    </div>
  );
}
