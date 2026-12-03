import { createServerClient } from "@supabase/ssr";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

/** Cliente com a sessão do usuário logado (admin). */
export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(toSet) {
          try {
            toSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // chamado de um Server Component: o middleware atualiza a sessão
          }
        },
      },
    },
  );
}

/** Cliente público, sem sessão (leitura do catálogo e funções protegidas pelo SERVER_SECRET). */
export function createPublicClient() {
  return createPlainClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false },
  });
}

export function serverSecret() {
  // trim: evita erro se a chave for colada com espaço ou quebra de linha no painel da hospedagem
  const s = process.env.SERVER_SECRET?.trim();
  if (!s) throw new Error("SERVER_SECRET não configurado");
  return s;
}
