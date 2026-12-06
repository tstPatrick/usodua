export type Fit = "pequeno" | "certinho" | "grande";

export const FIT_LABEL: Record<Fit, string> = { pequeno: "Pequeno", certinho: "Certinho", grande: "Grande" };
export const FIT_SUMMARY: Record<Fit, string> = { pequeno: "costuma vestir pequeno", certinho: "veste certinho", grande: "costuma vestir grande" };

export const STORE_TAGS = ["Entrega rápida", "Embalagem", "Atendimento", "Qualidade das peças", "Preço", "Site fácil de usar"];

export type PublicReview = { id: string; rating: number; fit: Fit | null; comment: string | null; author: string; created_at: string };

export type ReviewItem = { product_id: string; name: string; color: string; size: string; image_url: string | null };
export type OrderReview = { eligible: boolean; done: boolean; items: ReviewItem[] };

/** Média, total e o tamanho mais citado (só quando a maioria concorda). */
export function summarize(list: PublicReview[]) {
  const count = list.length;
  const avg = count ? list.reduce((s, r) => s + r.rating, 0) / count : 0;
  const fits = list.map((r) => r.fit).filter((f): f is Fit => !!f);
  let fit: Fit | null = null;
  if (fits.length >= 2) {
    const tally = fits.reduce<Record<string, number>>((m, f) => ({ ...m, [f]: (m[f] ?? 0) + 1 }), {});
    const [top, n] = Object.entries(tally).sort((a, b) => b[1] - a[1])[0];
    if (n / fits.length >= 0.6) fit = top as Fit;
  }
  return { count, avg, fit };
}

export const avgLabel = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
