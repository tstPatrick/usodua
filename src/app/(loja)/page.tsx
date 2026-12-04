import Image from "next/image";
import Link from "next/link";
import { coverImage, getCategories, getProducts, getSettings } from "@/lib/catalog";
import ProductCard from "@/components/loja/ProductCard";
import { Benefits } from "@/components/loja/Footer";
import { ArrowIcon } from "@/components/loja/Icons";

export default async function Home() {
  const [s, categories, featured, latest] = await Promise.all([
    getSettings(), getCategories(), getProducts({ featured: true, limit: 8 }), getProducts({ limit: 8 }),
  ]);
  const highlights = featured.length ? featured : latest;
  // imagem de cada categoria: a foto cadastrada ou a capa de um produto dela
  const all = latest;
  const catImg = (id: string, url: string | null) => url ?? (() => { const p = all.find((x) => x.category_id === id); return p ? coverImage(p)?.url : undefined; })();

  return (
    <>
      <section className="container-dua pt-4 sm:pt-8">
        <div className="bg-blush rounded-[28px] overflow-hidden grid md:grid-cols-2">
          <div className="p-8 sm:p-14 flex flex-col justify-center gap-5 order-2 md:order-1">
            <span className="text-xs sm:text-[13px] font-semibold tracking-[0.22em] text-rose-dark">{s.hero_kicker}</span>
            <h1 className="h-serif text-5xl sm:text-7xl leading-[0.95]">{s.hero_title}</h1>
            <p className="text-base sm:text-lg text-muted leading-relaxed max-w-md">{s.hero_text}</p>
            <div className="flex flex-wrap gap-3 mt-2">
              <Link href="/categoria/todos" className="btn-primary">Confira agora <ArrowIcon /></Link>
            </div>
          </div>
          <div className="relative min-h-[320px] sm:min-h-[460px] order-1 md:order-2">
            <Image src={s.hero_image_url || "/img/hero.jpg"} alt="" fill priority sizes="(max-width: 768px) 100vw, 50vw" className="object-cover object-top" />
          </div>
        </div>
      </section>

      {categories.length > 0 && (
        <section aria-labelledby="cats" className="container-dua pt-12">
          <div className="flex items-end justify-between mb-6">
            <h2 id="cats" className="h-serif text-3xl sm:text-4xl">Compre por categoria</h2>
            <Link href="/categoria/todos" className="text-sm font-medium text-rose-dark hover:underline">Ver tudo →</Link>
          </div>
          <div className="flex gap-4 sm:gap-6 relative overflow-x-auto pb-2 -mx-4 px-4 sm:mx-0 sm:px-0 sm:grid sm:grid-cols-[repeat(auto-fit,minmax(120px,1fr))]">
            {categories.map((c) => {
              const img = catImg(c.id, c.image_url);
              return (
                <Link key={c.id} href={`/categoria/${c.slug}`} className="flex flex-col items-center gap-2 shrink-0 w-24 sm:w-auto group">
                  <span className="relative w-24 h-24 sm:w-full sm:h-auto sm:aspect-square rounded-full overflow-hidden bg-blush ring-2 ring-offset-4 ring-offset-bg ring-line group-hover:ring-rose-light">
                    {img ? <Image src={img} alt="" fill sizes="160px" className="object-cover object-[center_35%]" /> : <span className="absolute inset-0 grid place-items-center h-serif text-3xl">{c.name[0]}</span>}
                  </span>
                  <span className="text-sm sm:text-base font-medium text-wine">{c.name}</span>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      <section aria-labelledby="dest" className="container-dua pt-14">
        <span className="text-xs font-semibold tracking-[0.22em] text-rose">MAIS AMADOS</span>
        <h2 id="dest" className="h-serif text-3xl sm:text-4xl mt-1 mb-6">Destaques DUA</h2>
        {highlights.length ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
            {highlights.map((p) => <ProductCard key={p.id} p={p} pixDiscount={Number(s.pix_discount)} installments={s.max_installments} />)}
          </div>
        ) : (
          <p className="card p-10 text-center text-muted">Em breve, novidades por aqui.</p>
        )}
      </section>

      <Benefits s={s} />
    </>
  );
}
