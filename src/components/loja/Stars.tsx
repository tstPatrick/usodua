/** Estrelas só para mostrar (não clicáveis). */
export function Stars({ value, className = "text-base" }: { value: number; className?: string }) {
  const pct = Math.max(0, Math.min(100, (value / 5) * 100));
  return (
    <span className={`relative inline-block leading-none tracking-[0.12em] ${className}`} role="img" aria-label={`${value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} de 5 estrelas`}>
      <span className="text-[#ead9c4]" aria-hidden>★★★★★</span>
      <span className="absolute inset-0 overflow-hidden text-[#d99a00] whitespace-nowrap" style={{ width: `${pct}%` }} aria-hidden>★★★★★</span>
    </span>
  );
}
