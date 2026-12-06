import type { Metadata } from "next";
import Link from "next/link";
import { getSettings } from "@/lib/catalog";
import { DEFAULT_EXCHANGE_DEADLINE, DEFAULT_EXCHANGE_POLICY, renderPolicy } from "@/lib/exchange";

export const metadata: Metadata = {
  title: "Trocas e devoluções",
  description: "Como trocar, devolver ou desistir de uma compra na DUA.",
};

export default async function TrocasPage() {
  const s = await getSettings();
  const deadline = s.exchange_deadline?.trim() || DEFAULT_EXCHANGE_DEADLINE;
  const policy = s.exchange_policy?.trim() || DEFAULT_EXCHANGE_POLICY;
  const quick = [
    { b: deadline, t: "para pedir a troca, a partir do recebimento" },
    { b: "7 dias", t: "para desistir da compra e receber o dinheiro de volta" },
    { b: "90 dias", t: "para peças com defeito de fabricação" },
  ];
  const wa = s.whatsapp?.replace(/\D/g, "");
  const pill = "inline-flex items-center rounded-full border-[1.5px] border-rose text-rose-dark px-4 py-2 text-[15px] font-medium hover:bg-blush";

  return (
    <div className="container-dua py-6 sm:py-10">
      <article className="card max-w-3xl mx-auto p-5 sm:p-10 text-[16px] leading-relaxed">
        <nav aria-label="Você está em" className="text-sm text-muted">
          <Link href="/" className="hover:text-rose">Início</Link> › <span>Trocas e devoluções</span>
        </nav>
        <h1 className="h-serif text-4xl sm:text-5xl mt-2 mb-5">Trocas e devoluções</h1>

        <div className="grid sm:grid-cols-3 gap-2.5 mb-6">
          {quick.map((q) => (
            <div key={q.t} className="bg-blush rounded-2xl px-4 py-3.5">
              <b className="block h-serif text-[26px] leading-tight font-semibold">{q.b}</b>
              <span className="text-sm">{q.t}</span>
            </div>
          ))}
        </div>

        {renderPolicy(policy)}

        {(wa || s.contact_email || s.instagram) && (
          <div className="flex flex-wrap gap-2.5 mt-2" aria-label="Contatos">
            {wa && <a className={pill} href={`https://wa.me/55${wa}`} target="_blank" rel="noopener">WhatsApp {s.whatsapp}</a>}
            {s.contact_email && <a className={pill} href={`mailto:${s.contact_email}`}>{s.contact_email}</a>}
            {s.instagram && <a className={pill} href={`https://instagram.com/${s.instagram.replace("@", "")}`} target="_blank" rel="noopener">Instagram {s.instagram}</a>}
          </div>
        )}

        <p className="text-[13px] text-muted border-t border-line mt-8 pt-3">
          Esta política segue o Código de Defesa do Consumidor (arts. 26 e 49).
        </p>
      </article>
    </div>
  );
}
