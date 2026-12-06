import "server-only";

export type Point = { lat: number; lng: number };
export type GeoResult = Point & { label: string; precision: "rua" | "bairro" | "cidade" };

/** Folga sobre a linha reta para chegar perto da distância de rua. */
export const ROAD_FACTOR = 1.2;
const UA = "LojaDUA/1.0 (loja online)";

type ViaCep = { erro?: boolean | string; logradouro?: string; bairro?: string; localidade?: string; uf?: string };

async function getJson<T>(url: string, headers: Record<string, string> = {}): Promise<T | null> {
  try {
    const res = await fetch(url, { headers: { Accept: "application/json", ...headers }, cache: "no-store", signal: AbortSignal.timeout(7000) });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

// O serviço de mapa aceita no máximo 1 consulta por segundo: as consultas entram numa fila.
let queue: Promise<unknown> = Promise.resolve();
let last = 0;
function throttled<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const wait = last + 1100 - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    try { return await fn(); } finally { last = Date.now(); }
  });
  queue = run.catch(() => undefined);
  return run;
}

async function nominatim(params: Record<string, string>): Promise<Point | null> {
  return throttled(() => nominatimNow(params));
}

async function nominatimNow(params: Record<string, string>): Promise<Point | null> {
  // a busca livre (q) não aceita o campo country junto: o país vai no próprio texto
  const base: Record<string, string> = params.q ? { q: `${params.q}, Brasil` } : { ...params, country: "Brazil" };
  const qs = new URLSearchParams({ ...base, format: "json", limit: "1" });
  const data = await getJson<{ lat: string; lon: string }[]>(`https://nominatim.openstreetmap.org/search?${qs}`, { "User-Agent": UA, "Accept-Language": "pt-BR" });
  const hit = data?.[0];
  if (!hit) return null;
  const lat = Number(hit.lat), lng = Number(hit.lon);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

const cache = new Map<string, GeoResult>();

/**
 * Localiza um CEP no mapa: tenta a rua, depois o bairro, depois a cidade.
 * Retorna null se não achar nada (aí o frete usa o valor fixo).
 */
export async function geocodeCep(cep: string): Promise<GeoResult | null> {
  if (!/^\d{8}$/.test(cep)) return null;
  const hit = cache.get(cep);
  if (hit) return hit;
  const r = await locate(cep);
  if (r) { if (cache.size > 500) cache.clear(); cache.set(cep, r); }
  return r;
}

async function locate(cep: string): Promise<GeoResult | null> {
  const v = await getJson<ViaCep>(`https://viacep.com.br/ws/${cep}/json/`);
  if (v && !v.erro && v.localidade && v.uf) {
    const city = v.localidade, state = v.uf;
    const place = [v.bairro, city].filter(Boolean).join(", ");
    if (v.logradouro) {
      const p = await nominatim({ street: v.logradouro, city, state });
      if (p) return { ...p, label: `${v.logradouro}, ${place} · ${state}`, precision: "rua" };
    }
    if (v.bairro) {
      const p = await nominatim({ q: `${v.bairro}, ${city}, ${state}` });
      if (p) return { ...p, label: `${place} · ${state}`, precision: "bairro" };
    }
    // Só usa o centro da cidade quando o CEP é da cidade inteira (cidades pequenas).
    // Num CEP de rua ou bairro, o centro da cidade daria uma distância errada: melhor cobrar o frete fixo.
    if (!v.logradouro && !v.bairro) {
      const p = await nominatim({ city, state });
      if (p) return { ...p, label: `${city} · ${state}`, precision: "cidade" };
    }
    return null;
  }
  // reserva: BrasilAPI às vezes traz as coordenadas do CEP
  const b = await getJson<{ city?: string; neighborhood?: string; state?: string; location?: { coordinates?: { latitude?: string; longitude?: string } } }>(
    `https://brasilapi.com.br/api/cep/v2/${cep}`,
  );
  const lat = Number(b?.location?.coordinates?.latitude), lng = Number(b?.location?.coordinates?.longitude);
  if (b && Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0) {
    return { lat, lng, label: [b.neighborhood, b.city].filter(Boolean).join(", ") + (b.state ? ` · ${b.state}` : ""), precision: "bairro" };
  }
  return null;
}

/** Distância em linha reta (km). */
export function haversineKm(a: Point, b: Point) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Distância estimada de rua, em km com uma casa decimal. */
export const roadKm = (a: Point, b: Point) => Math.round(haversineKm(a, b) * ROAD_FACTOR * 10) / 10;

export type DistanceRule = { base: number; perKm: number; min: number; max: number | null };

/** Frete = taxa base + valor por km, respeitando mínimo e máximo. */
export function distancePrice(km: number, r: DistanceRule) {
  let p = r.base + r.perKm * km;
  if (p < r.min) p = r.min;
  if (r.max != null && r.max > 0 && p > r.max) p = r.max;
  return Math.round(p * 100) / 100;
}
