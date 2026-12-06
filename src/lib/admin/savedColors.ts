import type { SupabaseClient } from "@supabase/supabase-js";

export type SavedColor = { name: string; hex: string; uses: number };

const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();

function mostCommon(m: Map<string, number>) {
  let best = "", n = -1;
  for (const [k, v] of m) if (v > n) { best = k; n = v; }
  return best;
}

/**
 * As cores já usadas nos produtos, uma por nome (sem diferenciar maiúscula ou acento),
 * com o nome e o tom mais usados. As mais usadas vêm primeiro.
 */
export async function getSavedColors(supabase: SupabaseClient): Promise<SavedColor[]> {
  const { data } = await supabase.from("product_variants").select("color, color_hex, product_id").limit(5000);
  const groups = new Map<string, { names: Map<string, number>; hexes: Map<string, number>; products: Set<string> }>();
  for (const v of data ?? []) {
    const name = String(v.color ?? "").trim();
    if (!name) continue;
    const k = plain(name);
    const g = groups.get(k) ?? { names: new Map(), hexes: new Map(), products: new Set<string>() };
    // conta por produto, não por tamanho
    if (!g.products.has(v.product_id)) {
      g.names.set(name, (g.names.get(name) ?? 0) + 1);
      if (v.color_hex) g.hexes.set(v.color_hex, (g.hexes.get(v.color_hex) ?? 0) + 1);
      g.products.add(v.product_id);
    }
    groups.set(k, g);
  }
  return [...groups.values()]
    .map((g) => ({ name: mostCommon(g.names), hex: mostCommon(g.hexes) || "#f4eee6", uses: g.products.size }))
    .sort((a, b) => b.uses - a.uses || a.name.localeCompare(b.name, "pt-BR"));
}

export const findSaved = (list: SavedColor[], name: string) => list.find((c) => plain(c.name) === plain(name));
