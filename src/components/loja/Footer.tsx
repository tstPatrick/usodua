import Image from "next/image";
import Link from "next/link";
import type { Category, Settings } from "@/lib/types";
import { CardIcon, LockIcon, ShieldIcon, SwapIcon, TruckIcon } from "./Icons";
import { brl } from "@/lib/format";

export function Benefits({ s }: { s: Settings }) {
  const items = [
    { icon: <ShieldIcon />, t: "Compra 100% segura", d: "Seus dados protegidos" },
    { icon: <TruckIcon />, t: "Entrega em Salvador e região", d: `Grátis acima de ${brl(s.free_shipping_min)}` },
    { icon: <CardIcon />, t: `Parcele em até ${s.max_installments}x`, d: "Sem juros no cartão" },
    { icon: <SwapIcon />, t: "Troca fácil", d: `Até ${s.exchange_deadline || "7 dias úteis"} após o recebimento` },
  ];
  return (
    <section aria-label="Vantagens" className="container-dua grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 py-12">
      {items.map((i) => (
        <div key={i.t} className="card flex items-center gap-4 p-5">
          <span className="w-12 h-12 rounded-2xl bg-blush grid place-items-center text-rose shrink-0">{i.icon}</span>
          <div><strong className="block font-semibold text-wine">{i.t}</strong><span className="text-sm text-muted">{i.d}</span></div>
        </div>
      ))}
    </section>
  );
}

export default function Footer({ categories, s }: { categories: Category[]; s: Settings }) {
  return (
    <footer className="bg-blush border-t border-line mt-8">
      <div className="container-dua py-12 flex flex-wrap justify-between gap-10">
        <div className="max-w-xs flex flex-col gap-3">
          <Image src="/img/logo-dua.png" alt="DUA" width={96} height={72} className="h-16 w-auto self-start" />
          <p className="text-sm text-muted leading-relaxed">Moda feminina com peças que valorizam você.</p>
        </div>
        <nav aria-label="Loja" className="flex flex-col gap-2 text-sm">
          <strong className="text-xs tracking-[0.18em] text-rose-dark mb-1">LOJA</strong>
          <Link href="/categoria/todos" className="text-wine hover:text-rose">Novidades</Link>
          {categories.map((c) => <Link key={c.id} href={`/categoria/${c.slug}`} className="text-wine hover:text-rose">{c.name}</Link>)}
        </nav>
        <div className="flex flex-col gap-2 text-sm">
          <strong className="text-xs tracking-[0.18em] text-rose-dark mb-1">ATENDIMENTO</strong>
          {s.whatsapp && <a href={`https://wa.me/55${s.whatsapp.replace(/\D/g, "")}`} target="_blank" className="text-wine hover:text-rose">WhatsApp</a>}
          {s.instagram && <a href={`https://instagram.com/${s.instagram.replace("@", "")}`} target="_blank" className="text-wine hover:text-rose">Instagram {s.instagram}</a>}
          {s.contact_email && <a href={`mailto:${s.contact_email}`} className="text-wine hover:text-rose">{s.contact_email}</a>}
          <Link href="/trocas" className="text-wine hover:text-rose">Trocas e devoluções</Link>
          <span className="text-muted">Trocas em até {s.exchange_deadline || "7 dias úteis"}</span>
        </div>
        <div className="flex flex-col gap-3 text-sm max-w-xs">
          <strong className="text-xs tracking-[0.18em] text-rose-dark">PAGAMENTO</strong>
          <div className="flex flex-wrap gap-2">
            {["Pix", "Visa", "Mastercard", "Elo"].map((p) => <span key={p} className="bg-white border border-line rounded-lg px-3 py-1 font-semibold text-xs text-wine">{p}</span>)}
          </div>
          <span className="flex items-center gap-2 text-muted"><LockIcon className="w-4 h-4 text-rose" /> Site protegido com HTTPS</span>
        </div>
      </div>
      <div className="container-dua border-t border-line py-5 text-xs text-muted">© {new Date().getFullYear()} DUA. Todos os direitos reservados.</div>
    </footer>
  );
}
