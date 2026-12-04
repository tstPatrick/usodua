/** Paleta de cores comuns em moda, com nome. */
export const FASHION_COLORS: { name: string; hex: string }[] = [
  { name: "Branco", hex: "#ffffff" }, { name: "Off White", hex: "#f5f0e6" }, { name: "Bege", hex: "#d9c3a5" },
  { name: "Nude", hex: "#e3bc9a" }, { name: "Caramelo", hex: "#b5733a" }, { name: "Marrom", hex: "#6b4226" },
  { name: "Café", hex: "#4b3226" }, { name: "Preto", hex: "#111111" }, { name: "Cinza", hex: "#9e9e9e" },
  { name: "Chumbo", hex: "#4a4a4f" }, { name: "Rosa bebê", hex: "#f6c9d4" }, { name: "Rosa", hex: "#e88aa6" },
  { name: "Pink", hex: "#e0457b" }, { name: "Rosê", hex: "#c98b8b" }, { name: "Vermelho", hex: "#c62828" },
  { name: "Vinho", hex: "#6d1a36" }, { name: "Terracota", hex: "#b5523b" }, { name: "Laranja", hex: "#f08a24" },
  { name: "Amarelo", hex: "#f2c94c" }, { name: "Verde militar", hex: "#5b6b3a" }, { name: "Verde água", hex: "#8fd3c1" },
  { name: "Verde", hex: "#2e7d32" }, { name: "Azul bebê", hex: "#a9cceb" }, { name: "Azul", hex: "#1e5aa8" },
  { name: "Azul marinho", hex: "#1b2a4a" }, { name: "Jeans", hex: "#4f6d8f" }, { name: "Lilás", hex: "#c3a6d8" },
  { name: "Roxo", hex: "#6a3d9a" },
];

export const HEX_RE = /^#?([0-9a-f]{6})$/i;
export const toRgb = (hex: string) => {
  const n = parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
export const toHex = (r: number, g: number, b: number) => "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");

export type Lab = [number, number, number];

/** sRGB → CIE Lab (D65). */
const lin = (v: number) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const LIN = Array.from({ length: 256 }, (_, i) => lin(i));
const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);

export function rgbToLab(r: number, g: number, b: number): Lab {
  const R = LIN[r], G = LIN[g], B = LIN[b];
  const x = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047);
  const y = f(0.2126 * R + 0.7152 * G + 0.0722 * B);
  const z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
/** Neutros (quase sem cor) recebem o nome pela claridade; a paleta erra fácil aqui por causa da luz da foto. */
function neutralName([L, a, b]: Lab) {
  if (Math.hypot(a, b) >= 7) return null;
  if (L >= 86) return b >= 4 ? "Off White" : "Branco";
  if (L >= 52) return "Cinza";
  if (L >= 25) return "Chumbo";
  return "Preto";
}

/** Nome da cor mais próxima da paleta (distância "redmean", próxima da percepção humana). */
export function suggestColorName(hex: string) {
  if (!HEX_RE.test(hex)) return "";
  const [r1, g1, b1] = toRgb(hex);
  const neutral = neutralName(rgbToLab(r1, g1, b1));
  if (neutral) return neutral;
  let best = FASHION_COLORS[0], bestD = Infinity;
  for (const c of FASHION_COLORS) {
    const [r2, g2, b2] = toRgb(c.hex);
    const rm = (r1 + r2) / 2;
    const d = (2 + rm / 256) * (r1 - r2) ** 2 + 4 * (g1 - g2) ** 2 + (2 + (255 - rm) / 256) * (b1 - b2) ** 2;
    if (d < bestD) { bestD = d; best = c; }
  }
  return best.name;
}
