/**
 * Porta de entrada do site na Cloudflare: repassa tudo para o Next.js (OpenNext) e só ajusta o cache
 * das fotos otimizadas (/_next/image).
 *
 * Por quê: o OpenNext só manda o celular guardar a foto se o Supabase disser que ela nunca muda, e o
 * Supabase não diz. Mas os arquivos da loja nunca são trocados no mesmo endereço (cada envio ganha um
 * nome novo com data e hora), então cada foto pode ficar guardada no celular por 1 ano.
 */
// eslint-disable-next-line @typescript-eslint/ban-ts-comment -- o arquivo pode ou não existir na hora da checagem
// @ts-ignore O arquivo é gerado por `opennextjs-cloudflare build` e não tem tipos
import handler from "./.open-next/worker.js";

type Ctx = { waitUntil(p: Promise<unknown>): void; passThroughOnException(): void };
const YEAR = "public, max-age=31536000, immutable";

const worker = {
  async fetch(request: Request, env: unknown, ctx: Ctx): Promise<Response> {
    const res: Response = await handler.fetch(request, env, ctx);
    if (res.status === 200 && !res.headers.has("Cache-Control") && new URL(request.url).pathname === "/_next/image") {
      const cached = new Response(res.body, res);
      cached.headers.set("Cache-Control", YEAR);
      return cached;
    }
    return res;
  },
};

export default worker;
