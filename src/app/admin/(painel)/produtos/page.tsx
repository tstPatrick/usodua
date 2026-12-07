import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import ProductsList from "@/components/admin/ProductsList";

export default async function ProdutosPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const supabase = await createClient();
  let query = supabase
    .from("products")
    .select("id, code, name, price, promo_price, pix_price, active, categories(name), product_variants(stock, color), product_images(url, path, position)")
    .order("created_at", { ascending: false });
  if (q) query = query.or(`name.ilike.%${q.replace(/[%,()]/g, "")}%,code.ilike.%${q.replace(/[%,()]/g, "")}%`);
  const { data: products, error } = await query;

  return (
    <div className="flex flex-col gap-5 max-w-6xl pb-20">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="h-serif text-4xl">Produtos</h1>
        <Link href="/admin/produtos/novo" className="btn-primary">+ Novo produto</Link>
      </div>
      <form className="flex gap-2 max-w-md">
        <label htmlFor="q" className="sr-only">Buscar</label>
        <input id="q" name="q" defaultValue={q} placeholder="Buscar por nome ou código" className="input" />
        <button className="btn-dark h-11">Buscar</button>
      </form>
      {error && <p className="text-red-700">Erro ao carregar: {error.message}</p>}
      <ProductsList products={(products ?? []).map((p) => ({
        id: p.id, code: p.code, name: p.name, price: Number(p.price), promo_price: p.promo_price == null ? null : Number(p.promo_price),
        pix_price: p.pix_price == null ? null : Number(p.pix_price), active: p.active,
        category: (p.categories as unknown as { name: string } | null)?.name ?? null,
        stock: (p.product_variants ?? []).reduce((s, v) => s + v.stock, 0),
        colors: new Set((p.product_variants ?? []).map((v) => v.color)).size,
        image: [...(p.product_images ?? [])].sort((a, b) => a.position - b.position)[0]?.url ?? null,
        paths: (p.product_images ?? []).map((i) => i.path).filter(Boolean),
      }))} />
    </div>
  );
}
