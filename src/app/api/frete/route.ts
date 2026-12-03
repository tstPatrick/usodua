import { NextResponse } from "next/server";
import { quoteShipping, ShippingError } from "@/lib/shipping";

export async function POST(req: Request) {
  try {
    const { cep, items } = await req.json();
    const clean = String(cep ?? "").replace(/\D/g, "");
    const list = Array.isArray(items) ? items.slice(0, 50).map((i) => ({ variant_id: String(i.variant_id), quantity: Math.max(1, Math.min(20, Number(i.quantity) || 1)) })) : [];
    return NextResponse.json({ quotes: await quoteShipping(clean, list) });
  } catch (e) {
    const msg = e instanceof ShippingError ? e.message : "Não foi possível calcular o frete agora.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
