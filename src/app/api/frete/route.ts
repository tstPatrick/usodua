import { NextResponse } from "next/server";
import { quoteShipping } from "@/lib/shipping";

export async function POST(req: Request) {
  try {
    const { cep, items } = await req.json();
    const clean = String(cep ?? "").replace(/\D/g, "");
    const list = Array.isArray(items) ? items.slice(0, 50).map((i) => ({ variant_id: String(i.variant_id), quantity: Math.max(1, Math.min(20, Number(i.quantity) || 1)) })) : [];
    return NextResponse.json({ quotes: await quoteShipping(clean, list) });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
