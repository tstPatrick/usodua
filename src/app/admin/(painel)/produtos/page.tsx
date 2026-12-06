import Link from "next/link";
import Image from "next/image";
import { createClient } from "@/lib/supabase/server";
import { brl } from "@/lib/format";
import DeleteProductButton from "@/components/admin/DeleteProductButton";

export default async function ProdutosPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const supabase = await createClient();
  let query = supabase
    .from("products")
    .select("id, code, name, price, promo_price, pix_price, active, categories(name), product_variants(stock), product_images(url, path, position)")
    .order("created_at", { ascending: false });
  if (q) query = query.or(`name.ilike.%${q.replace(/[%,()]/g, "")}%,code.ilike.%${q.replace(/[%,()]/g, "")}%`);
  const { data: products, error } = await query;

  return (
    <div className="flex flex-col gap-6 max-w-6xl">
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
      <div className="card relative overflow-x-auto">
        <table className="w-full text-left text-[15px]">
          <thead className="text-sm text-muted border-b border-line">
            <tr><th className="p-3">Produto</th><th className="p-3">Código</th><th className="p-3">Categoria</th><th className="p-3">Preço</th><th className="p-3">Estoque</th><th className="p-3">Status</th><th className="p-3"><span className="sr-only">Ações</span></th></tr>
          </thead>
          <tbody>
            {products?.map((p) => {
              const img = [...(p.product_images ?? [])].sort((a, b) => a.position - b.position)[0];
              const stock = (p.product_variants ?? []).reduce((s, v) => s + v.stock, 0);
              const cat = p.categories as unknown as { name: string } | null;
              return (
                <tr key={p.id} className="border-b border-line last:border-0 hover:bg-blush/40">
                  <td className="p-3">
                    <Link href={`/admin/produtos/${p.id}`} className="flex items-center gap-3 font-medium text-wine hover:text-rose">
                      <span className="w-12 h-14 rounded-lg bg-blush overflow-hidden shrink-0 relative">
                        {img && <Image src={img.url} alt="" fill sizes="48px" className="object-cover" />}
                      </span>
                      {p.name}
                    </Link>
                  </td>
                  <td className="p-3 text-sm whitespace-nowrap">{p.code}</td>
                  <td className="p-3 text-sm">{cat?.name ?? "—"}</td>
                  <td className="p-3 text-sm whitespace-nowrap">
                    <span className="block">{p.promo_price ? <><s className="text-muted">{brl(p.price)}</s> {brl(p.promo_price)}</> : brl(p.price)} <span className="text-muted text-xs">cartão</span></span>
                    {p.pix_price != null && <span className="block text-rose-dark">{brl(Math.min(Number(p.pix_price), Number(p.promo_price ?? p.price)))} <span className="text-xs">Pix</span></span>}
                  </td>
                  <td className={`p-3 text-sm ${stock === 0 ? "text-red-700 font-semibold" : ""}`}>{stock === 0 ? "Esgotado" : `${stock} un.`}</td>
                  <td className="p-3 text-sm whitespace-nowrap">{p.active ? <span className="rounded-full bg-[#e5f4e4] text-[#1d5b22] px-3 py-1">No site</span> : <span className="rounded-full bg-[#f0efec] text-[#4a4a48] px-3 py-1">Oculto</span>}</td>
                  <td className="p-3 text-right"><DeleteProductButton id={p.id} name={p.name} paths={(p.product_images ?? []).map((i) => i.path).filter(Boolean)} /></td>
                </tr>
              );
            })}
            {!products?.length && (
              <tr><td colSpan={7} className="p-8 text-center text-muted">Nenhum produto ainda. Clique em “Novo produto” para cadastrar o primeiro.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
