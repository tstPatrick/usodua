import { createClient } from "@/lib/supabase/server";
import ColorsManager from "@/components/admin/ColorsManager";

export const dynamic = "force-dynamic";

export default async function CoresPage() {
  const supabase = await createClient();
  const [{ data: colors, error }, { data: used }] = await Promise.all([
    supabase.from("colors").select("id, name, hex, position").order("position").order("name"),
    supabase.from("product_variants").select("color, product_id").limit(5000),
  ]);
  // em quantos produtos cada cor aparece (sem diferenciar maiúscula)
  const uses: Record<string, number> = {};
  const seen = new Set<string>();
  for (const v of used ?? []) {
    const k = String(v.color).trim().toLowerCase();
    if (seen.has(`${k}|${v.product_id}`)) continue;
    seen.add(`${k}|${v.product_id}`);
    uses[k] = (uses[k] ?? 0) + 1;
  }
  return (
    <div className="flex flex-col gap-6 max-w-3xl">
      <div>
        <h1 className="h-serif text-4xl">Cores</h1>
        <p className="text-muted mt-1">Cadastre aqui as cores que você trabalha. Todo produto novo já começa com elas, e você só tira as que a peça não tem.</p>
      </div>
      {error && <p className="text-red-700">Erro ao carregar: {error.message}</p>}
      <ColorsManager initial={colors ?? []} uses={uses} />
    </div>
  );
}
