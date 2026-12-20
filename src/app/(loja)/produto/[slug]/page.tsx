import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { coverImage, getProduct, getProductReviews, getProducts, getSettings } from "@/lib/catalog";
import ProductReviews from "@/components/loja/ProductReviews";
import { summarize } from "@/lib/reviews";
import ProductBuy from "@/components/loja/ProductBuy";
import ProductCard from "@/components/loja/ProductCard";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await getProduct((await params).slug);
  if (!p) return {};
  const img = coverImage(p);
  return { title: p.name, description: p.description ?? undefined, openGraph: { images: img ? [img.url] : [] } };
}

export default async function ProdutoPage({ params }: Props) {
  const { slug } = await params;
  const [p, s] = await Promise.all([getProduct(slug), getSettings()]);
  if (!p) notFound();
  // Avaliações e "Você também vai amar" ao mesmo tempo (antes, um esperava o outro)
  const [reviews, sameCategory] = await Promise.all([
    getProductReviews(p.id),
    p.category_id ? getProducts({ categoryId: p.category_id, limit: 5 }) : Promise.resolve([]),
  ]);
  const sum = summarize(reviews);
  const related = sameCategory.filter((x) => x.id !== p.id).slice(0, 4);

  return (
    <div className="container-dua py-6 sm:py-10">
      <ProductBuy p={p} pixDiscount={Number(s.pix_discount)} installments={s.max_installments} exchangeDeadline={s.exchange_deadline} rating={sum.count ? { avg: sum.avg, count: sum.count } : null} />
      <ProductReviews reviews={reviews} />
      {related.length > 0 && (
        <section className="mt-16">
          <h2 className="h-serif text-3xl mb-6">Você também vai amar</h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
            {related.map((r) => <ProductCard key={r.id} p={r} pixDiscount={Number(s.pix_discount)} installments={s.max_installments} />)}
          </div>
        </section>
      )}
    </div>
  );
}
