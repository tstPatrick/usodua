import type { SupabaseClient } from "@supabase/supabase-js";

/** Exclui produtos (cores, estoque, fotos e avaliações saem junto) e depois apaga os arquivos das fotos. Devolve o erro, se houver. */
export async function deleteProducts(supabase: SupabaseClient, ids: string[], paths: string[]) {
  if (!ids.length) return null;
  const { error } = await supabase.from("products").delete().in("id", ids);
  if (error) return error.message;
  if (paths.length) await supabase.storage.from("produtos").remove(paths);
  return null;
}
