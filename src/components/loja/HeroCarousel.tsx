"use client";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";

const DELAY = 5000;

/** Fotos do banner: passam sozinhas a cada 5 s; dá para passar com o dedo, com as setas ou com os pontinhos. */
export default function HeroCarousel({ images }: { images: string[] }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  // As outras fotos só começam a baixar depois da primeira aparecer (ela é a maior coisa da tela)
  const [rest, setRest] = useState(false);
  const touch = useRef<number | null>(null);
  const n = images.length;
  const go = useCallback((k: number) => { setRest(true); setI(((k % n) + n) % n); }, [n]);

  useEffect(() => {
    // Garantia: se a primeira foto falhar, as outras aparecem mesmo assim
    const t = window.setTimeout(() => setRest(true), 4000);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    if (n < 2 || paused) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = window.setInterval(() => { if (!document.hidden) setI((x) => (x + 1) % n); }, DELAY);
    return () => window.clearInterval(t);
  }, [n, paused]);

  return (
    <div
      className="absolute inset-0"
      role={n > 1 ? "region" : undefined}
      aria-roledescription={n > 1 ? "carrossel" : undefined}
      aria-label={n > 1 ? "Fotos da coleção" : undefined}
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}
      onTouchStart={(e) => { touch.current = e.touches[0].clientX; setPaused(true); }}
      onTouchEnd={(e) => {
        const start = touch.current; touch.current = null; setPaused(false);
        if (start === null) return;
        const dx = e.changedTouches[0].clientX - start;
        if (Math.abs(dx) > 40) go(i + (dx < 0 ? 1 : -1));
      }}
    >
      {images.map((src, k) => (k === 0 || rest) && (
        <Image key={src + k} src={src} alt="" fill priority={k === 0}
          onLoad={k === 0 ? () => setRest(true) : undefined}
          sizes="(max-width: 768px) 100vw, 50vw"
          className={`object-cover object-top transition-opacity duration-700 ease-out ${k === i ? "opacity-100" : "opacity-0"}`}
          aria-hidden={k !== i} />
      ))}
      {n > 1 && (
        <>
          <button type="button" aria-label="Foto anterior" onClick={() => go(i - 1)}
            className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/85 text-wine text-2xl leading-none grid place-items-center shadow hover:bg-white">‹</button>
          <button type="button" aria-label="Próxima foto" onClick={() => go(i + 1)}
            className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/85 text-wine text-2xl leading-none grid place-items-center shadow hover:bg-white">›</button>
          <div className="absolute bottom-3 inset-x-0 flex justify-center gap-1">
            {images.map((_, k) => (
              <button key={k} type="button" aria-label={`Foto ${k + 1} de ${n}`} aria-current={k === i}
                onClick={() => go(k)} className="h-6 grid place-items-center px-1">
                <span className={`block h-2 rounded-full bg-white shadow transition-all ${k === i ? "w-6" : "w-2 opacity-60"}`} />
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
