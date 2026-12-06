import { createClient } from "@/lib/supabase/server";
import { getSavedColors } from "@/lib/admin/savedColors";
import StockEntry, { type StockProduct } from "@/components/admin/StockEntry";

export const dynamic = "force-dynamic";

export default async function EstoquePage({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const { p } = await searchParams;
  const supabase = await createClient();
  const [{ data, error }, savedColors] = await Promise.all([
    supabase
      .from("products")
      .select("id, code, name, active, updated_at, product_variants(id, color, color_hex, size, stock, position), product_images(url, position)")
      .order("name"),
    getSavedColors(supabase),
  ]);
  const products: StockProduct[] = (data ?? []).map((r) => ({
    id: r.id, code: r.code, name: r.name, active: r.active,
    image: [...(r.product_images ?? [])].sort((a, b) => a.position - b.position)[0]?.url ?? null,
    variants: [...(r.product_variants ?? [])].sort((a, b) => a.position - b.position),
  }));
  return (
    <div className="flex flex-col gap-6 max-w-5xl">
      <div>
        <h1 className="h-serif text-4xl">Estoque</h1>
        <p className="text-muted mt-1">Chegou mercadoria? Escolha o produto e digite só quantas peças chegaram. O site soma com o que já tem.</p>
      </div>
      {error && <p className="text-red-700">Erro ao carregar: {error.message}</p>}
      <StockEntry products={products} savedColors={savedColors} initialId={p ?? null} />
    </div>
  );
}
