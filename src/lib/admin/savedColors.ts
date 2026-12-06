import type { SupabaseClient } from "@supabase/supabase-js";

/** Cor cadastrada na página Cores. */
export type SavedColor = { id?: string; name: string; hex: string };

/** As cores cadastradas, na ordem da página Cores. */
export async function getSavedColors(supabase: SupabaseClient): Promise<SavedColor[]> {
  const { data } = await supabase.from("colors").select("id, name, hex").order("position").order("name");
  return (data ?? []).map((c) => ({ id: c.id, name: c.name, hex: c.hex }));
}
