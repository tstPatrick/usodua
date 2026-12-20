// Blocos cinza-rosados que aparecem enquanto a página carrega (sem piscar para quem prefere menos movimento).
export function Bone({ className = "", style }: { className?: string; style?: React.CSSProperties }) {
  return <span aria-hidden="true" style={style} className={`block bg-blush motion-safe:animate-pulse ${/\brounded/.test(className) ? "" : "rounded-xl"} ${className}`} />;
}

export function Loading({ children }: { children: React.ReactNode }) {
  return <div role="status" aria-live="polite" aria-busy="true"><span className="sr-only">Carregando…</span>{children}</div>;
}

export function CardGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
      {Array.from({ length: count }, (_, k) => (
        <div key={k} className="card overflow-hidden flex flex-col">
          <Bone className="aspect-[4/5] rounded-none" />
          <div className="p-3 sm:p-4 flex flex-col gap-2">
            <Bone className="h-3.5 w-16" />
            <Bone className="h-4 w-4/5" />
            <Bone className="h-5 w-1/2 mt-1" />
            <Bone className="h-3 w-2/3" />
          </div>
        </div>
      ))}
    </div>
  );
}
