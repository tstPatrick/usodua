export const brl = (v: number | string | null | undefined) =>
  Number(v ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function slugify(s: string) {
  return s
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

/** SKU = CODIGO-4 letras da cor-TAMANHO (mesma regra da planilha). */
export function makeSku(code: string, color: string, size: string) {
  const c = color.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, "").slice(0, 4);
  return `${code}-${c}-${size}`.toUpperCase();
}

export const finalPrice = (p: { price: number; promo_price: number | null }) =>
  Number(p.promo_price ?? p.price);

export const onlyDigits = (s: string) => s.replace(/\D/g, "");
