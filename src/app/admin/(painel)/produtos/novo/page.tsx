import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import ProductForm from "@/components/admin/ProductForm";
import { getDetailLibrary } from "@/lib/admin/detailLibrary";

export default async function NovoProduto() {
  const supabase = await createClient();
  const [{ data: categories }, { data: settings }, library, { data: codeRows }] = await Promise.all([
    supabase.from("categories").select("*").order("position"),
    supabase.from("store_settings").select("pix_discount, max_installments").single(),
    getDetailLibrary(supabase),
    supabase.from("products").select("code"),
  ]);
  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/produtos" className="text-sm text-rose-dark hover:underline">← Produtos</Link>
      <h1 className="h-serif text-4xl">Novo produto</h1>
      <ProductForm categories={categories ?? []} pixDiscount={Number(settings?.pix_discount ?? 0.05)} installments={Number(settings?.max_installments ?? 6)} library={library} codes={(codeRows ?? []).map((r) => r.code)} />
    </div>
  );
}
