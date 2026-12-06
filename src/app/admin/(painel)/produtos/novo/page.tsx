import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import ProductForm from "@/components/admin/ProductForm";
import { getDetailLibrary } from "@/lib/admin/detailLibrary";
import { getSavedColors } from "@/lib/admin/savedColors";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function NovoProduto({ searchParams }: { searchParams: Promise<{ salvo?: string }> }) {
  const { salvo } = await searchParams;
  const savedId = salvo && UUID.test(salvo) ? salvo : null;
  const supabase = await createClient();
  const [{ data: categories }, { data: settings }, library, savedColors, { data: codeRows }, { data: saved }] = await Promise.all([
    supabase.from("categories").select("*").order("position"),
    supabase.from("store_settings").select("pix_discount, max_installments").single(),
    getDetailLibrary(supabase),
    getSavedColors(supabase),
    supabase.from("products").select("code"),
    savedId
      ? supabase.from("products").select("id, name, code, slug, active").eq("id", savedId).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/produtos" className="text-sm text-rose-dark hover:underline">← Produtos</Link>
      {saved && (
        <div role="status" className="rounded-xl bg-[#e5f4e4] text-[#1d5b22] px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="mr-auto">
            ✓ <b>{saved.name}</b> ({saved.code}) foi cadastrado{saved.active ? " e já está na loja." : " como rascunho. Ele não aparece na loja até você publicar."}
          </span>
          <Link href={`/admin/produtos/${saved.id}`} className="text-sm font-semibold underline">Editar este produto</Link>
          {saved.active && <Link href={`/produto/${saved.slug}`} target="_blank" className="text-sm font-semibold underline">Ver na loja ↗</Link>}
        </div>
      )}
      <h1 className="h-serif text-4xl">{saved ? "Cadastrar o próximo" : "Novo produto"}</h1>
      <ProductForm key={savedId ?? "novo"} categories={categories ?? []} pixDiscount={Number(settings?.pix_discount ?? 0.05)} installments={Number(settings?.max_installments ?? 6)} library={library} codes={(codeRows ?? []).map((r) => r.code)} savedColors={savedColors} />
    </div>
  );
}
