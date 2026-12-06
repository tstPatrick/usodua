export type Category = { id: string; name: string; slug: string; image_url: string | null; position: number; active: boolean };

export type Variant = {
  id: string; product_id: string; color: string; color_hex: string | null; size: string; stock: number; sku: string; position: number;
};

export type ProductImage = { id: string; product_id: string; color: string | null; path: string; url: string; position: number };

export type Measure = {
  id?: string; product_id?: string; size: string; bust: number | null; waist: number | null; hip: number | null;
  length: number | null; sleeve: number | null; position: number;
};

export type Badge = "novo" | "mais_vendido" | "promocao" | "ultimas";

export type Product = {
  id: string; code: string; slug: string; name: string; category_id: string | null; collection: string | null;
  description: string | null; fabric: string | null; care: string | null; price: number; promo_price: number | null; pix_price: number | null;
  badge: Badge | null; weight_g: number | null; length_cm: number | null; width_cm: number | null; height_cm: number | null;
  model_info: string | null; featured: boolean; active: boolean; created_at: string;
};

export type ProductFull = Product & {
  categories?: Pick<Category, "name" | "slug"> | null;
  product_variants: Variant[];
  product_images: ProductImage[];
  size_measures?: Measure[];
};

export type Settings = {
  pix_discount: number; free_shipping_min: number; flat_shipping: number; max_installments: number; delivery_days: string;
  ship_distance: boolean; ship_base: number; ship_per_km: number; ship_min: number; ship_max: number | null;
  announcement: string; hero_kicker: string; hero_title: string; hero_text: string; hero_image_url: string | null;
  whatsapp: string | null; instagram: string | null; contact_email: string | null;
  label_title: string; label_message: string; label_format: LabelFormat;
  exchange_deadline: string; exchange_policy: string; exchange_cards: { value: string; text: string }[];
  hero_images: HeroImage[];
};

export type HeroImage = { url: string; path: string | null };

export type LabelFormat = "termica" | "a4";

export type OrderStatus = "aguardando_pagamento" | "pago" | "em_separacao" | "enviado" | "entregue" | "cancelado";

export const BADGES: Record<Badge, string> = {
  novo: "Novo", mais_vendido: "Mais vendido", promocao: "Promoção", ultimas: "Últimas peças",
};

export const ORDER_STATUS: Record<OrderStatus, string> = {
  aguardando_pagamento: "Aguardando pagamento", pago: "Pago", em_separacao: "Em separação",
  enviado: "Enviado", entregue: "Entregue", cancelado: "Cancelado",
};

export const PAYMENT_LABEL: Record<string, string> = { pix: "Pix", cartao: "Cartão de crédito", boleto: "Boleto" };

export const SIZES = ["PP", "P", "M", "G", "GG", "Único"];

export const STATUS_COLOR: Record<string, string> = {
  aguardando_pagamento: "bg-[#f9eeda] text-[#6b4a12]", pago: "bg-[#e7f1fb] text-[#164a7a]", em_separacao: "bg-[#efedff] text-[#3d2f8f]",
  enviado: "bg-[#f9ece7] text-[#7a3315]", entregue: "bg-[#e5f4e4] text-[#1d5b22]", cancelado: "bg-[#f0efec] text-[#4a4a48]",
};

