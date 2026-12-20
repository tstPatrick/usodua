import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getCategories, getProducts, getSettings } from "@/lib/catalog";
import ProductCard from "@/components/loja/ProductCard";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ q?: string; ordem?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const cat = (await getCategories()).find((c) => c.slug === slug);
  return { title: cat?.name ?? "Todos os produtos" };
}

export default async function CategoriaPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const { q, ordem } = await searchParams;
  // As três consultas saem juntas (antes, os produtos esperavam a lista de categorias)
  const [categories, s, products] = await Promise.all([
    getCategories(), getSettings(), getProducts({ categorySlug: slug === "todos" ? undefined : slug, q, order: ordem }),
  ]);
  const cat = categories.find((c) => c.slug === slug);
  if (slug !== "todos" && !cat) notFound();
  const title = q ? `Busca: “${q}”` : cat?.name ?? "Todos os produtos";
  const qs = (o?: string) => `?${new URLSearchParams({ ...(q ? { q } : {}), ...(o ? { ordem: o } : {}) })}`;

  return (
    <div className="container-dua py-8 sm:py-12">
      <nav aria-label="Categorias" className="flex gap-2 relative overflow-x-auto pb-3 -mx-4 px-4 sm:mx-0 sm:px-0">
        <Link href="/categoria/todos" className={`shrink-0 rounded-full px-4 h-10 inline-flex items-center text-sm border ${slug === "todos" && !q ? "bg-wine text-white border-wine" : "bg-white text-wine border-line"}`}>Todos</Link>
        {categories.map((c) => (
          <Link key={c.id} href={`/categoria/${c.slug}`} className={`shrink-0 rounded-full px-4 h-10 inline-flex items-center text-sm border ${c.slug === slug ? "bg-wine text-white border-wine" : "bg-white text-wine border-line"}`}>{c.name}</Link>
        ))}
      </nav>
      <div className="flex flex-wrap items-end justify-between gap-3 mt-6 mb-6">
        <div>
          <h1 className="h-serif text-4xl sm:text-5xl">{title}</h1>
          <p className="text-sm text-muted mt-1">{products.length} {products.length === 1 ? "produto" : "produtos"}</p>
        </div>
        <div className="flex gap-2 text-sm" aria-label="Ordenar">
          <Link href={qs()} className={`px-3 py-2 rounded-full ${!ordem ? "bg-blush text-rose-dark font-medium" : "text-wine"}`}>Novidades</Link>
          <Link href={qs("menor")} className={`px-3 py-2 rounded-full ${ordem === "menor" ? "bg-blush text-rose-dark font-medium" : "text-wine"}`}>Menor preço</Link>
          <Link href={qs("maior")} className={`px-3 py-2 rounded-full ${ordem === "maior" ? "bg-blush text-rose-dark font-medium" : "text-wine"}`}>Maior preço</Link>
        </div>
      </div>
      {products.length ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
          {products.map((p) => <ProductCard key={p.id} p={p} pixDiscount={Number(s.pix_discount)} installments={s.max_installments} />)}
        </div>
      ) : (
        <div className="card p-10 text-center text-muted">Nenhum produto encontrado. <Link href="/categoria/todos" className="text-rose-dark underline">Ver todos</Link></div>
      )}
    </div>
  );
}
