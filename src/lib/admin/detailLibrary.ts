import type { SupabaseClient } from "@supabase/supabase-js";
import type { DetailSource } from "@/components/admin/DetailHelpers";

/** Produtos já cadastrados (mais recentes primeiro), para sugerir tecido, cuidados, descrição etc. */
export async function getDetailLibrary(supabase: SupabaseClient, exceptId?: string): Promise<DetailSource[]> {
  let q = supabase
    .from("products")
    .select("id, name, code, description, fabric, care, model_info, collection, weight_g, length_cm, width_cm, height_cm, categories(name), product_images(url, position), size_measures(size, bust, waist, hip, length, sleeve, position)")
    .order("updated_at", { ascending: false })
    .limit(200);
  if (exceptId) q = q.neq("id", exceptId);
  const { data } = await q;
  return (data ?? []).map((p) => {
    const cat = p.categories as unknown as { name: string } | null;
    const img = [...(p.product_images ?? [])].sort((a, b) => a.position - b.position)[0];
    const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));
    return {
      id: p.id, name: p.name, code: p.code, category: cat?.name ?? null, image: img?.url ?? null,
      description: p.description, fabric: p.fabric, care: p.care, model_info: p.model_info, collection: p.collection,
      weight_g: n(p.weight_g), length_cm: n(p.length_cm), width_cm: n(p.width_cm), height_cm: n(p.height_cm),
      measures: [...(p.size_measures ?? [])].sort((a, b) => a.position - b.position)
        .map((m) => ({ size: m.size, bust: n(m.bust), waist: n(m.waist), hip: n(m.hip), length: n(m.length), sleeve: n(m.sleeve) })),
    };
  });
}
