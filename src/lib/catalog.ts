import { cache } from "react";
import { createPublicClient } from "@/lib/supabase/server";
import type { Category, ProductFull, Settings } from "@/lib/types";

const PRODUCT_SELECT = "*, categories(name, slug), product_variants(*), product_images(*)";
const PRODUCT_SELECT_BY_CATEGORY = "*, categories!inner(name, slug), product_variants(*), product_images(*)";

export const getSettings = cache(async (): Promise<Settings> => {
  const { data } = await createPublicClient().from("store_settings").select("*").single();
  return data as Settings;
});

export const getCategories = cache(async (): Promise<Category[]> => {
  const { data } = await createPublicClient().from("categories").select("*").eq("active", true).order("position");
  return data ?? [];
});

export async function getProducts(opts: { categoryId?: string; categorySlug?: string; featured?: boolean; q?: string; order?: string; limit?: number } = {}) {
  // Filtrar pelo endereço da categoria dispensa esperar a lista de categorias antes
  let q = createPublicClient().from("products").select(opts.categorySlug ? PRODUCT_SELECT_BY_CATEGORY : PRODUCT_SELECT).eq("active", true);
  if (opts.categoryId) q = q.eq("category_id", opts.categoryId);
  if (opts.categorySlug) q = q.eq("categories.slug", opts.categorySlug);
  if (opts.featured) q = q.eq("featured", true);
  if (opts.q) {
    const term = opts.q.replace(/[%,()]/g, " ").trim();
    q = q.or(`name.ilike.%${term}%,description.ilike.%${term}%,collection.ilike.%${term}%`);
  }
  if (opts.order === "menor") q = q.order("price", { ascending: true });
  else if (opts.order === "maior") q = q.order("price", { ascending: false });
  else q = q.order("created_at", { ascending: false });
  if (opts.limit) q = q.limit(opts.limit);
  const { data } = await q;
  return (data ?? []) as ProductFull[];
}

export async function getProduct(slug: string) {
  const { data } = await createPublicClient()
    .from("products").select(`${PRODUCT_SELECT}, size_measures(*)`).eq("slug", slug).eq("active", true).maybeSingle();
  return data as ProductFull | null;
}

/** Foto de capa: primeira foto da primeira cor (ou geral). */
export function coverImage(p: ProductFull, color?: string) {
  const imgs = [...(p.product_images ?? [])].sort((a, b) => a.position - b.position);
  const firstColor = color ?? [...p.product_variants].sort((a, b) => a.position - b.position)[0]?.color;
  return imgs.find((i) => i.color === firstColor) ?? imgs.find((i) => !i.color) ?? imgs[0];
}

export function colorsOf(p: ProductFull) {
  const seen = new Map<string, string>();
  [...p.product_variants].sort((a, b) => a.position - b.position).forEach((v) => {
    if (!seen.has(v.color)) seen.set(v.color, v.color_hex ?? "#eee");
  });
  return [...seen.entries()].map(([name, hex]) => ({ name, hex }));
}

export const inStock = (p: ProductFull) => p.product_variants.some((v) => v.stock > 0);

/** Avaliações aprovadas de uma peça, das mais novas para as mais antigas. */
export async function getProductReviews(productId: string) {
  const { data } = await createPublicClient().from("reviews")
    .select("id, rating, fit, comment, author, created_at").eq("product_id", productId).eq("status", "publicada")
    .order("created_at", { ascending: false }).limit(200);
  return (data ?? []) as import("./reviews").PublicReview[];
}
