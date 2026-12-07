import Image from "next/image";
import Link from "next/link";
import type { Category, Settings } from "@/lib/types";
import { CardIcon, InstagramIcon, LockIcon, ShieldIcon, SwapIcon, TruckIcon, WhatsIcon } from "./Icons";
import { brl } from "@/lib/format";

export function Benefits({ s }: { s: Settings }) {
  const items = [
    { icon: <ShieldIcon />, t: "Compra 100% segura", d: "Seus dados protegidos" },
    { icon: <TruckIcon />, t: "Entrega em Salvador e região", d: `Grátis acima de ${brl(s.free_shipping_min)}` },
    { icon: <CardIcon />, t: `Parcele em até ${s.max_installments}x`, d: "No cartão de crédito" },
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

const PAYMENTS = [
  { f: "pix", n: "Pix" }, { f: "visa", n: "Visa" }, { f: "mastercard", n: "Mastercard" },
  { f: "elo", n: "Elo" }, { f: "amex", n: "American Express" }, { f: "hipercard", n: "Hipercard" },
];
const siteHost = () => {
  try { return new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://usodua.eservicos.workers.dev").host; } catch { return "usodua.eservicos.workers.dev"; }
};

export default function Footer({ categories, s }: { categories: Category[]; s: Settings }) {
  return (
    <footer className="bg-blush border-t border-line mt-8">
      <div className="container-dua py-12 flex flex-wrap justify-between gap-10">
        <div className="max-w-xs flex flex-col gap-3">
          <Image src="/img/logo-dua.png" alt="DUA" width={96} height={72} className="h-16 w-auto self-start" />
          <p className="text-sm text-muted leading-relaxed">Moda feminina com peças que valorizam você.</p>
          <div className="flex gap-2">
            {s.instagram && (
              <a href={`https://instagram.com/${s.instagram.replace("@", "")}`} target="_blank" rel="noopener" aria-label={`Instagram da DUA (${s.instagram})`}
                className="w-10 h-10 rounded-xl grid place-items-center text-white bg-[linear-gradient(45deg,#f9a03c,#e1306c_45%,#833ab4)] hover:opacity-90">
                <InstagramIcon />
              </a>
            )}
            {s.whatsapp && (
              <a href={`https://wa.me/55${s.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noopener" aria-label="WhatsApp da DUA"
                className="w-10 h-10 rounded-xl grid place-items-center text-white bg-[#25d366] hover:opacity-90">
                <WhatsIcon className="w-6 h-6" />
              </a>
            )}
          </div>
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
        <div className="flex flex-col gap-3 text-sm max-w-sm">
          <strong className="text-xs tracking-[0.18em] text-rose-dark">FORMAS DE PAGAMENTO</strong>
          <ul className="flex flex-wrap gap-1.5 sm:gap-2" aria-label="Formas de pagamento aceitas">
            {PAYMENTS.map((p) => (
              <li key={p.f}><Image src={`/img/pagamento/${p.f}.svg`} alt={p.n} title={p.n} width={56} height={35} unoptimized className="h-[33px] w-[52px] sm:h-[35px] sm:w-14 rounded-md border border-line bg-white" /></li>
            ))}
          </ul>
          <strong className="text-xs tracking-[0.18em] text-rose-dark mt-3">SEGURANÇA</strong>
          <div className="flex flex-wrap gap-2">
            <a href={`https://transparencyreport.google.com/safe-browsing/search?url=${siteHost()}&hl=pt_BR`} target="_blank" rel="noopener"
              className="flex items-center gap-2 bg-white border border-line rounded-lg px-3 py-1.5 hover:border-rose" title="Consultar a situação do site na Navegação segura do Google">
              <ShieldIcon className="w-6 h-6 text-[#1e8e3e]" />
              <span className="leading-tight"><b className="block text-[13px] text-wine font-semibold">Navegação segura</b><span className="text-[11px] text-muted">consultar no Google ↗</span></span>
            </a>
            <span className="flex items-center gap-2 bg-white border border-line rounded-lg px-3 py-1.5">
              <LockIcon className="w-5 h-5 text-rose" />
              <span className="leading-tight"><b className="block text-[13px] text-wine font-semibold">Site protegido</b><span className="text-[11px] text-muted">conexão segura (HTTPS)</span></span>
            </span>
          </div>
        </div>
      </div>
      <div className="container-dua border-t border-line py-5 text-xs text-muted">© {new Date().getFullYear()} DUA. Todos os direitos reservados.</div>
    </footer>
  );
}
