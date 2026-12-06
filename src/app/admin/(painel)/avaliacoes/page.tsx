import { createClient } from "@/lib/supabase/server";
import ReviewsManager, { type AdminReview, type AdminFeedback } from "@/components/admin/ReviewsManager";

export const dynamic = "force-dynamic";

export default async function AvaliacoesPage() {
  const supabase = await createClient();
  const [{ data: reviews, error }, { data: feedback }] = await Promise.all([
    supabase.from("reviews").select("id, rating, fit, comment, author, status, created_at, products(name, slug)").order("created_at", { ascending: false }).limit(300),
    supabase.from("store_feedback").select("id, order_number, author, rating, tags, comment, created_at").order("created_at", { ascending: false }).limit(300),
  ]);
  return (
    <div className="flex flex-col gap-6 max-w-4xl">
      <div>
        <h1 className="h-serif text-4xl">Avaliações</h1>
        <p className="text-muted mt-1">As clientes avaliam pela página do pedido, depois que você marca o pedido como Entregue. A avaliação de uma peça só aparece na loja quando você publica.</p>
      </div>
      {error && <p className="text-red-700">Erro ao carregar: {error.message}</p>}
      <ReviewsManager reviews={(reviews ?? []) as unknown as AdminReview[]} feedback={(feedback ?? []) as AdminFeedback[]} />
    </div>
  );
}
