/** Desenho simples da peça, escolhido pelo nome da categoria. Usado na loja e no painel. */
const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function pathFor(name: string) {
  const t = plain(name);
  if (/bolsa|bag|mochila|carteira|acessorio/.test(t)) return "M12 19h24l3 21H9zM18 19v-3a6 6 0 0 1 12 0v3";
  if (/regata/.test(t)) return "M17 8v6q7 6 14 0V8M17 14q-4 4-4 10v16h22V24q0-6-4-10";
  if (/\btop/.test(t)) return "M15 14q9-5 18 0l2 12q-11 4-22 0z";
  if (/body|bodies/.test(t)) return "M17 8v6q7 6 14 0V8M17 14q-4 4-4 10v10l8 6h6l8-6V24q0-6-4-10";
  if (/manga longa|casaco|jaqueta|blazer|cardigan/.test(t)) return "M18 8l-9 6-3 22h5l3-16v20h20V20l3 16h5l-3-22-9-6q-6 5-12 0z";
  if (/tee|camiseta/.test(t)) return "M18 10l-8 5 3 5 4-2v14h14V18l4 2 3-5-8-5q-6 4-12 0z";
  if (/short|bermuda/.test(t)) return "M12 12h24l3 20h-12l-3-10-3 10H9z";
  if (/saia/.test(t)) return "M16 10h16l6 28H10z";
  if (/calca|legging|pantalona|jeans/.test(t)) return "M14 8h20l2 32h-8l-4-22-4 22h-8z";
  if (/vestido|macac/.test(t)) return "M18 6v6q6 5 12 0V6M18 12l-4 8 4 2-8 18h28l-8-18 4-2-4-8";
  return "M18 8l-8 6 4 6 3-2v22h14V18l3 2 4-6-8-6q-6 5-12 0z";
}

export default function CategoryIcon({ name, className = "w-11 h-11", strokeWidth = 2 }: { name: string; className?: string; strokeWidth?: number }) {
  return (
    <svg viewBox="0 0 48 48" className={className} fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinejoin="round" strokeLinecap="round" aria-hidden>
      <path d={pathFor(name)} />
    </svg>
  );
}
