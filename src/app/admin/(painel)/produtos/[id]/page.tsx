import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import ProductForm from "@/components/admin/ProductForm";
import { getDetailLibrary } from "@/lib/admin/detailLibrary";
import { getSavedColors } from "@/lib/admin/savedColors";
import type { ProductFull } from "@/lib/types";

export default async function EditarProduto({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ salvo?: string }> }) {
  const { id } = await params;
  const { salvo } = await searchParams;
  const supabase = await createClient();
  const [{ data: product }, { data: categories }, { data: settings }, library, savedColors, { data: codeRows }] = await Promise.all([
    supabase.from("products").select("*, product_variants(*), product_images(*), size_measures(*)").eq("id", id).maybeSingle(),
    supabase.from("categories").select("*").order("position"),
    supabase.from("store_settings").select("pix_discount, max_installments").single(),
    getDetailLibrary(supabase, id),
    getSavedColors(supabase),
    supabase.from("products").select("code").neq("id", id),
  ]);
  if (!product) notFound();
  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/produtos" className="text-sm text-rose-dark hover:underline">← Produtos</Link>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="h-serif text-4xl">{product.name}</h1>
        {product.active && <Link href={`/produto/${product.slug}`} target="_blank" className="text-sm text-rose-dark hover:underline">Ver na loja ↗</Link>}
      </div>
      {salvo && <p role="status" className="rounded-xl bg-[#e5f4e4] text-[#1d5b22] px-4 py-3 text-sm">Produto cadastrado com sucesso!</p>}
      <ProductForm key={product.updated_at} product={product as ProductFull} categories={categories ?? []} pixDiscount={Number(settings?.pix_discount ?? 0.05)} installments={Number(settings?.max_installments ?? 6)} library={library} codes={(codeRows ?? []).map((r) => r.code)} savedColors={savedColors} />
    </div>
  );
}
