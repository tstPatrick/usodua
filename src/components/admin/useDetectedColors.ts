"use client";
import { useEffect, useState } from "react";
import { detectGarmentColors, type DetectedColor } from "@/lib/colorDetect";

export type ColorSuggestion = DetectedColor & { photos: number };

/** Analisa as fotos (uma por vez, em segundo plano) e devolve as cores achadas em cada uma. */
export function useDetectedColors(urls: string[]) {
  const [found, setFound] = useState<Record<string, DetectedColor[]>>({});
  const key = urls.join("|");

  useEffect(() => {
    let alive = true;
    (async () => {
      for (const u of urls) {
        if (!alive) return;
        try {
          const r = await detectGarmentColors(u);
          if (alive) setFound((f) => (f[u] ? f : { ...f, [u]: r }));
        } catch {
          if (alive) setFound((f) => ({ ...f, [u]: [] }));
        }
      }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const pending = urls.some((u) => !found[u]);
  return { found, pending };
}

/** Junta as cores de várias fotos: soma a presença de cada nome e guarda o tom da foto em que ele aparece mais. */
export function mergeSuggestions(lists: DetectedColor[][]): ColorSuggestion[] {
  const by = new Map<string, ColorSuggestion & { best: number }>();
  for (const list of lists) {
    for (const c of list) {
      const cur = by.get(c.name);
      if (!cur) by.set(c.name, { ...c, photos: 1, best: c.share });
      else {
        cur.share += c.share; cur.photos++;
        if (c.share > cur.best) { cur.best = c.share; cur.hex = c.hex; }
      }
    }
  }
  return [...by.values()].sort((a, b) => b.share - a.share).map((c) => ({ hex: c.hex, name: c.name, share: c.share, photos: c.photos }));
}
