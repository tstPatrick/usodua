/**
 * Chama uma função pública do banco direto do navegador, sem carregar a biblioteca do Supabase
 * (que pesa ~75 KB no checkout e na página do pedido). Mesmo endereço, mesma chave pública.
 */
export async function publicRpc<T>(fn: string, args: Record<string, unknown>): Promise<{ data: T | null; error: { message: string } | null }> {
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(args),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) return { data: null, error: { message: String(body?.message ?? `erro ${res.status}`) } };
    return { data: body as T, error: null };
  } catch {
    return { data: null, error: { message: "sem conexão" } };
  }
}
