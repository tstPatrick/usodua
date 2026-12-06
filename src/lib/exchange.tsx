import type { ReactNode } from "react";

/** Prazo de troca padrão: aparece no rodapé, no produto e no topo da página de trocas. */
export const DEFAULT_EXCHANGE_DEADLINE = "7 dias úteis";

/** Quadro do topo da página de trocas (valor grande + texto curto). */
export type ExchangeCard = { value: string; text: string };

export const DEFAULT_EXCHANGE_CARDS: ExchangeCard[] = [
  { value: DEFAULT_EXCHANGE_DEADLINE, text: "para pedir a troca, a partir do recebimento" },
  { value: "7 dias", text: "para desistir da compra e receber o dinheiro de volta" },
  { value: "90 dias", text: "para peças com defeito de fabricação" },
];

/** Quadros prontos para mostrar: o 1º usa sempre o prazo para troca; quadros sem valor somem. */
export function exchangeCards(deadline: string | null | undefined, cards: ExchangeCard[] | null | undefined): ExchangeCard[] {
  const list = Array.isArray(cards) && cards.length ? cards : DEFAULT_EXCHANGE_CARDS;
  return list
    .map((c, i) => ({ value: String((i === 0 ? deadline?.trim() || DEFAULT_EXCHANGE_DEADLINE : c?.value) ?? "").trim(), text: String(c?.text ?? "").trim() }))
    .filter((c) => c.value);
}

/**
 * Texto padrão da página Trocas e devoluções. É editável em Configurações.
 * Formato simples: "## " título, "- " lista, "1. " passo, **negrito**, linha em branco separa parágrafos.
 */
export const DEFAULT_EXCHANGE_POLICY = `Queremos que você ame a sua peça. Se o tamanho ou o modelo não ficou como esperava, a gente resolve.

## Troca de tamanho ou modelo
As trocas podem ser solicitadas em até **7 dias úteis** após o recebimento da peça.

A troca pode ser feita por outro tamanho, outra cor ou outro produto de mesmo valor ou maior, pagando a diferença. Sem a peça desejada em estoque, você recebe um vale-compra no valor da peça.

O frete de envio da peça para troca é por conta da cliente, e o frete para enviar a nova peça é por conta da loja.

## Condições da peça
Para realizar a troca, a peça deverá estar:
- com a etiqueta original;
- sem sinais de uso, manchas, rasgos ou odores;
- em perfeitas condições de conservação, exatamente como foi recebida.

Peças que chegarem fora dessas condições serão devolvidas a você.

## Desistência da compra
Comprou pelo site e se arrependeu? Você pode desistir em até **7 dias corridos** após o recebimento e receber de volta o valor pago, incluindo o frete. A peça precisa voltar nas mesmas condições descritas acima. O valor é devolvido pela mesma forma de pagamento: estorno no cartão ou Pix.

## Peça com defeito
Se a peça tiver defeito de fabricação, fale com a gente em até **90 dias** após o recebimento. Você escolhe entre troca por uma peça igual, outra peça ou o dinheiro de volta. Nesse caso, todo o frete é por conta da loja.

## Como pedir
1. Mande uma mensagem com o **número do pedido** e o que deseja: troca, desistência ou defeito (com fotos, se for defeito).
2. A gente responde com as instruções de envio da peça.
3. Quando a peça chega e é conferida, enviamos a nova peça, o vale ou o reembolso.`;

/** **negrito** → <strong>. Tudo o mais vira texto puro (sem HTML). */
function inline(text: string, key: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") && part.length > 4
      ? <strong key={`${key}-${i}`} className="font-semibold text-wine">{part.slice(2, -2)}</strong>
      : part,
  );
}

type Block = { kind: "h" | "p" | "ul" | "ol"; lines: string[] };

/** Converte o texto da política em elementos React (seguro: nunca insere HTML). */
export function renderPolicy(text: string): ReactNode[] {
  const blocks: Block[] = [];
  for (const raw of (text ?? "").replace(/\r/g, "").split("\n")) {
    const line = raw.trim();
    if (!line) { blocks.push({ kind: "p", lines: [] }); continue; }
    let kind: Block["kind"] = "p";
    let body = line;
    if (/^#{1,3}\s+/.test(line)) { kind = "h"; body = line.replace(/^#{1,3}\s+/, ""); }
    else if (/^[-•*]\s+/.test(line)) { kind = "ul"; body = line.replace(/^[-•*]\s+/, ""); }
    else if (/^\d+[.)]\s+/.test(line)) { kind = "ol"; body = line.replace(/^\d+[.)]\s+/, ""); }
    const last = blocks[blocks.length - 1];
    if (kind !== "h" && last && last.kind === kind && last.lines.length) last.lines.push(body);
    else blocks.push({ kind, lines: [body] });
  }
  return blocks.filter((b) => b.lines.length).map((b, i) => {
    const k = `b${i}`;
    if (b.kind === "h") return <h2 key={k} className="h-serif text-3xl mt-8 mb-2">{inline(b.lines[0], k)}</h2>;
    if (b.kind === "ul") return (
      <ul key={k} className="list-disc pl-5 mb-3 flex flex-col gap-1 max-w-[64ch]">
        {b.lines.map((l, j) => <li key={j}>{inline(l, `${k}-${j}`)}</li>)}
      </ul>
    );
    if (b.kind === "ol") return (
      <ol key={k} className="mb-3 flex flex-col gap-3 max-w-[64ch]">
        {b.lines.map((l, j) => (
          <li key={j} className="grid grid-cols-[32px_minmax(0,1fr)] gap-2.5 items-start">
            <span className="w-7 h-7 rounded-full bg-rose text-white grid place-items-center text-sm font-semibold" aria-hidden>{j + 1}</span>
            <span><span className="sr-only">Passo {j + 1}: </span>{inline(l, `${k}-${j}`)}</span>
          </li>
        ))}
      </ol>
    );
    return <p key={k} className="mb-3 max-w-[66ch]">{b.lines.map((l, j) => <span key={j}>{j > 0 && <br />}{inline(l, `${k}-${j}`)}</span>)}</p>;
  });
}
