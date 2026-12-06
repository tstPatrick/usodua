import Image from "next/image";
import Link from "next/link";
import { brl, finalPrice, pixPrice } from "@/lib/format";
import { colorsOf, coverImage, inStock } from "@/lib/catalog";
import { BADGES, type ProductFull } from "@/lib/types";

export default function ProductCard({ p, pixDiscount, installments }: { p: ProductFull; pixDiscount: number; installments: number }) {
  const img = coverImage(p);
  const price = finalPrice(p);
  const available = inStock(p);
  return (
    <article className="group card overflow-hidden flex flex-col">
      <Link href={`/produto/${p.slug}`} className="flex flex-col flex-1">
        <div className="relative aspect-[4/5] bg-blush overflow-hidden">
          {img && <Image src={img.url} alt={p.name} fill quality={90} sizes="(max-width: 640px) 50vw, 25vw" className="object-cover transition-transform duration-500 group-hover:scale-[1.03]" />}
          {!available ? (
            <span className="absolute top-3 left-3 bg-white text-wine text-[11px] font-semibold tracking-wider px-3 py-1 rounded-full">ESGOTADO</span>
          ) : p.badge ? (
            <span className="absolute top-3 left-3 bg-white text-rose-dark text-[11px] font-semibold tracking-wider px-3 py-1 rounded-full uppercase">{BADGES[p.badge]}</span>
          ) : null}
        </div>
        <div className="p-3 sm:p-4 flex flex-col gap-1.5 flex-1">
          <div className="flex gap-1.5" aria-label="Cores">
            {colorsOf(p).map((c) => <span key={c.name} title={c.name} className="w-3.5 h-3.5 rounded-full ring-1 ring-inset ring-black/15" style={{ background: c.hex }} />)}
          </div>
          <h3 className="text-[15px] leading-snug text-ink">{p.name}</h3>
          <div className="flex items-baseline gap-2 flex-wrap mt-auto">
            <span className="text-lg sm:text-xl font-semibold text-wine">{brl(pixPrice(p, pixDiscount))}</span>
            <span className="text-xs text-muted">no Pix</span>
          </div>
          <span className="text-xs text-muted">
            {p.promo_price ? <s className="mr-1">{brl(p.price)}</s> : null}
            ou {installments}x de {brl(price / installments)}
          </span>
        </div>
      </Link>
    </article>
  );
}
