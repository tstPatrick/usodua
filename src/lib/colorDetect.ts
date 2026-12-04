import { rgbToLab, suggestColorName, toHex, type Lab } from "./colors";
export { rgbToLab };

export type DetectedColor = { hex: string; name: string; /** fração da peça (0 a 1) */ share: number };


const d2 = (a: Lab, b: Lab) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

/** Pele humana (faixa YCbCr clássica). Não é excluída: só pesa menos, para não perder peças nude. */
function isSkin(r: number, g: number, b: number) {
  const y = 0.299 * r + 0.587 * g + 0.114 * b;
  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  // exige tom quente marcado, para não confundir pele com branco/rosa-claro de tecido
  return y > 60 && cr >= 138 && cr <= 185 && cb >= 75 && cb <= 128 && r - g >= 25 && r - b >= 40;
}

/** k-means ponderado e determinístico (início pelo ponto mais distante). */
function kmeans(pts: Lab[], w: number[], k: number, iters = 12) {
  const n = pts.length;
  const centers: Lab[] = [];
  let first = 0;
  for (let i = 1; i < n; i++) if (w[i] > w[first]) first = i;
  centers.push([...pts[first]] as Lab);
  const best = new Float64Array(n).fill(Infinity);
  while (centers.length < k) {
    const c = centers[centers.length - 1];
    let pick = -1, pickScore = 0;
    for (let i = 0; i < n; i++) {
      best[i] = Math.min(best[i], d2(pts[i], c));
      const s = best[i] * w[i];
      if (s > pickScore) { pickScore = s; pick = i; }
    }
    if (pick < 0) break;
    centers.push([...pts[pick]] as Lab);
  }
  const assign = new Int32Array(n);
  for (let it = 0; it < iters; it++) {
    const sum = centers.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < n; i++) {
      let bi = 0, bd = Infinity;
      for (let j = 0; j < centers.length; j++) { const d = d2(pts[i], centers[j]); if (d < bd) { bd = d; bi = j; } }
      assign[i] = bi;
      const s = sum[bi];
      s[0] += pts[i][0] * w[i]; s[1] += pts[i][1] * w[i]; s[2] += pts[i][2] * w[i]; s[3] += w[i];
    }
    centers.forEach((c, j) => { const s = sum[j]; if (s[3] > 0) { c[0] = s[0] / s[3]; c[1] = s[1] / s[3]; c[2] = s[2] / s[3]; } });
  }
  return { centers, assign };
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    if (!src.startsWith("blob:") && !src.startsWith("data:")) img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Não foi possível abrir a foto."));
    img.src = src;
  });
}

/**
 * Marca o fundo: pixels ligados à borda por transições suaves e de cor parecida com a da moldura.
 * A borda de baixo fica de fora: a peça costuma ser cortada ali (foto da cintura para cima, por exemplo).
 */
export function backgroundMask(lab: Lab[], alpha: Uint8Array, W: number, H: number) {
  const N = W * H;
  const band = Math.max(2, Math.round(Math.min(W, H) * 0.05));
  const border: number[] = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (x < band || y < band || x >= W - band) border.push(y * W + x);
  }
  const bk = kmeans(border.map((i) => lab[i]), border.map(() => 1), 3, 8);
  const counts = bk.centers.map(() => 0);
  bk.assign.forEach((j) => counts[j]++);
  const bg = bk.centers.filter((_, j) => counts[j] / border.length > 0.15);
  const bgDist = (i: number) => Math.min(...bg.map((c) => d2(lab[i], c)));
  const isBg = new Uint8Array(N);
  const queue: number[] = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (x === 0 || y === 0 || x === W - 1) {
      const i = y * W + x;
      if (alpha[i] < 128 || bgDist(i) < 10 ** 2) { isBg[i] = 1; queue.push(i); }
    }
  }
  while (queue.length) {
    const i = queue.pop()!;
    const x = i % W, y = (i / W) | 0;
    const nb = [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1];
    for (const j of nb) {
      if (j < 0 || isBg[j]) continue;
      const dB = bgDist(j);
      if (alpha[j] < 128 || (d2(lab[j], lab[i]) < 1.5 ** 2 && dB < 8 ** 2)) { isBg[j] = 1; queue.push(j); }
    }
  }
  return isBg;
}

/**
 * Descobre as cores principais da peça numa foto.
 * 1. Remove o fundo: cores das bordas da foto, "pintando" a partir da borda.
 * 2. Dá mais peso ao centro da foto, onde a peça costuma estar.
 * 3. Pele conta menos (cabelo e acessórios saem por serem pequenos).
 * 4. Agrupa os tons e devolve até 3 cores, com nome da paleta.
 */
export function analyzePixels(data: Uint8ClampedArray, W: number, H: number): DetectedColor[] {
  const N = W * H;
  const lab: Lab[] = new Array(N);
  const rgb = new Uint8Array(N * 3);
  const alpha = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
    rgb[i * 3] = r; rgb[i * 3 + 1] = g; rgb[i * 3 + 2] = b;
    alpha[i] = data[i * 4 + 3];
    lab[i] = rgbToLab(r, g, b);
  }

  // --- 1. fundo: cresce a partir da borda em passos suaves (acompanha degradês e sombras do fundo) ---
  const isBg = backgroundMask(lab, alpha, W, H);
  let fg = 0;
  for (let i = 0; i < N; i++) if (!isBg[i]) fg++;
  // peça da mesma cor do fundo (ex.: blusa branca em fundo branco): ignora a remoção
  const useBg = fg / N > 0.12;

  // --- 2 e 3. pesos: centro, pele, sombras e brilhos extremos ---
  const pts: Lab[] = [], w: number[] = [], idx: number[] = [];
  const cx = W * 0.5, cy = H * 0.55, sx = W * 0.4, sy = H * 0.42;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (alpha[i] < 128 || (useBg && isBg[i])) continue;
    let wt = Math.exp(-(((x - cx) / sx) ** 2 + ((y - cy) / sy) ** 2) / 2);
    if (!useBg) wt *= wt; // sem fundo removido, confia mais no centro
    const r = rgb[i * 3], g = rgb[i * 3 + 1], b = rgb[i * 3 + 2];
    if (isSkin(r, g, b)) wt *= 0.15;
    if (wt < 0.02) continue;
    pts.push(lab[i]); w.push(wt); idx.push(i);
  }
  if (pts.length < 20) return [];

  // --- 4. agrupa ---
  const { centers, assign } = kmeans(pts, w, Math.min(5, pts.length));
  const groups = centers.map(() => ({ w: 0, r: 0, g: 0, b: 0, lw: 0, skin: 0 }));
  let total = 0;
  for (let p = 0; p < pts.length; p++) {
    const gr = groups[assign[p]], i = idx[p], wt = w[p];
    gr.w += wt; total += wt;
    if (isSkin(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2])) gr.skin += wt;
  }
  // tom do grupo: média da metade mais iluminada, para a sombra do tecido não escurecer a cor
  for (let p = 0; p < pts.length; p++) {
    const j = assign[p], gr = groups[j], i = idx[p], wt = w[p];
    if (pts[p][0] < centers[j][0]) continue;
    gr.r += rgb[i * 3] * wt; gr.g += rgb[i * 3 + 1] * wt; gr.b += rgb[i * 3 + 2] * wt; gr.lw += wt;
  }
  // grupo formado quase só por pele: só vale se for muito grande (peça nude)
  const list = groups.filter((g) => g.w > 0 && g.lw > 0).map((g) => ({
    rgb: [g.r / g.lw, g.g / g.lw, g.b / g.lw] as [number, number, number],
    share: g.w / total, skin: g.skin / g.w,
  })).filter((g) => g.skin < 0.35 || g.share > 0.5);

  // junta tons quase iguais e tons com o mesmo nome (ex.: o claro e a sombra do mesmo tecido)
  const merged: { rgb: [number, number, number]; share: number; name: string }[] = [];
  list.sort((a, b) => b.share - a.share);
  for (const g of list) {
    const name = suggestColorName(toHex(...g.rgb));
    const l = rgbToLab(...(g.rgb.map(Math.round) as [number, number, number]));
    const same = merged.find((m) => {
      if (m.name === name) return true;
      const o = rgbToLab(...(m.rgb.map(Math.round) as [number, number, number]));
      // a sombra muda sobretudo a claridade: ela pesa menos na comparação
      return (0.35 * (o[0] - l[0])) ** 2 + (o[1] - l[1]) ** 2 + (o[2] - l[2]) ** 2 < 9 ** 2;
    });
    if (same) same.share += g.share; // mantém o tom do grupo maior
    else merged.push({ rgb: g.rgb, share: g.share, name });
  }
  const sum = merged.reduce((s, m) => s + m.share, 0) || 1;
  return merged
    .map((m) => ({ hex: toHex(...m.rgb), name: m.name, share: m.share / sum }))
    .sort((a, b) => b.share - a.share)
    .filter((m, i) => i === 0 || m.share >= 0.14)
    .slice(0, 3);
}

const cache = new Map<string, Promise<DetectedColor[]>>();

/** Cores da peça numa foto (URL do site ou blob: de arquivo escolhido). Resultado fica em cache. */
export function detectGarmentColors(src: string): Promise<DetectedColor[]> {
  let p = cache.get(src);
  if (!p) {
    p = (async () => {
      const img = await loadImage(src);
      const scale = Math.min(1, 140 / Math.max(img.naturalWidth, img.naturalHeight));
      const W = Math.max(1, Math.round(img.naturalWidth * scale)), H = Math.max(1, Math.round(img.naturalHeight * scale));
      const c = document.createElement("canvas");
      c.width = W; c.height = H;
      const ctx = c.getContext("2d", { willReadFrequently: true })!;
      ctx.drawImage(img, 0, 0, W, H);
      return analyzePixels(ctx.getImageData(0, 0, W, H).data, W, H);
    })();
    p.catch(() => cache.delete(src));
    cache.set(src, p);
  }
  return p;
}
