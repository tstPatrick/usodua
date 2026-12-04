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
    } else if (y === H - 1) {
      // embaixo só entra o que é quase igual ao fundo (chão entre as pernas), nunca a barra da peça
      const i = y * W + x;
      if (alpha[i] < 128 || bgDist(i) < 4 ** 2) { isBg[i] = 1; queue.push(i); }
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

// ---------- tipo de peça ----------

export type GarmentPart = "top" | "bottom" | "full";
export const PART_LABEL: Record<GarmentPart, string> = { top: "Parte de cima", bottom: "Parte de baixo", full: "Peça inteira" };
export const PART_SHORT: Record<GarmentPart, string> = { top: "parte de cima", bottom: "parte de baixo", full: "peça" };

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const PART_WORDS: [GarmentPart, RegExp][] = [
  ["full", /vestido|macac|jardineira|conjunto|chemise|saida de praia|maio\b/],
  ["bottom", /short|saia|calca|bermuda|legging|pantalona|culote|biquini|jeans/],
  ["top", /blusa|regata|\btop|body|bodies|cropped|camis|\btee\b|manga|jaqueta|casaco|blazer|colete|kimono|cardigan|tricot|sueter|moletom/],
];

/** A palavra de tipo que aparece primeiro no texto ("Blusa com detalhe jeans" → parte de cima). */
function partOf(text: string): GarmentPart | null {
  let best: GarmentPart | null = null, at = Infinity;
  for (const [part, re] of PART_WORDS) {
    const m = re.exec(text);
    if (m && m.index < at) { at = m.index; best = part; }
  }
  return best;
}

/** Qual parte do corpo a peça ocupa: pela categoria; se ela não disser, pelo nome do produto. Na dúvida: parte de cima. */
export function partFromCategory(category?: string | null, productName?: string | null): GarmentPart {
  return partOf(norm(category ?? "")) ?? partOf(norm(productName ?? "")) ?? "top";
}

// ---------- análise ----------

type Prepared = {
  W: number; H: number; lab: Lab[]; rgb: Uint8Array;
  /** 1 = pessoa/peça (sem o fundo) */ fg: Uint8Array; bgRemoved: boolean;
};

export function prepare(data: Uint8ClampedArray, W: number, H: number): Prepared {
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
  const isBg = backgroundMask(lab, alpha, W, H);
  let fgCount = 0;
  for (let i = 0; i < N; i++) if (!isBg[i]) fgCount++;
  // peça da mesma cor do fundo (ex.: blusa branca em fundo branco): não dá para tirar o fundo
  const bgRemoved = fgCount / N > 0.12;
  const fg = new Uint8Array(N);
  for (let i = 0; i < N; i++) fg[i] = alpha[i] >= 128 && (!bgRemoved || !isBg[i]) ? 1 : 0;
  return { W, H, lab, rgb, fg, bgRemoved };
}

/**
 * Acha os ombros e a cintura pela medida da cabeça (como no desenho de moda).
 * Mede a largura da silhueta linha a linha: a cabeça é estreita, os ombros são o primeiro alargamento forte.
 * Devolve null quando não há pessoa reconhecível (foto só da peça, rosto cortado, pose deitada…).
 */
export function bodyBands(p: Prepared): { shoulders: number; waist: number } | null {
  if (!p.bgRemoved) return null;
  const { W, H, fg } = p;
  const width = new Array(H).fill(0);
  for (let y = 0; y < H; y++) { let c = 0; for (let x = 0; x < W; x++) c += fg[y * W + x]; width[y] = c; }
  let y0 = 0;
  while (y0 < H && width[y0] < W * 0.04) y0++;
  if (y0 >= H - 10) return null;
  const headRows = width.slice(y0, y0 + Math.max(4, Math.round(H * 0.07))).sort((a, b) => a - b);
  const headW = headRows[headRows.length >> 1];
  if (headW > W * 0.5) return null; // a silhueta já começa larga: não é uma cabeça
  let ys = -1;
  for (let y = y0 + Math.round(H * 0.04); y < H - 3; y++) {
    if (width[y] > 1.6 * headW && width[y + 1] > 1.6 * headW && width[y + 2] > 1.6 * headW) { ys = y; break; }
  }
  if (ys < 0 || ys - y0 < H * 0.05 || ys - y0 > H * 0.6) return null;
  const head = (ys - y0) / 1.3; // altura de uma cabeça
  const shoulders = Math.round(ys - 0.1 * head);
  let waist = Math.round(y0 + 3.2 * head);
  // ajuste fino: onde a cor da roupa muda de verdade (fim da blusa, começo do short/calça), perto da cintura estimada
  const rowMean = (from: number, to: number) => {
    const m: Lab = [0, 0, 0]; let n = 0;
    for (let y = Math.max(0, from); y < Math.min(H, to); y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!fg[i] || isSkin(p.rgb[i * 3], p.rgb[i * 3 + 1], p.rgb[i * 3 + 2])) continue;
      m[0] += p.lab[i][0]; m[1] += p.lab[i][1]; m[2] += p.lab[i][2]; n++;
    }
    return n >= 8 ? ([m[0] / n, m[1] / n, m[2] / n] as Lab) : null;
  };
  const span = waist - shoulders;
  let best = 0, bestY = -1;
  for (let y = shoulders + Math.round(span * 0.5); y < Math.min(H - 3, waist + span); y++) {
    const a = rowMean(y - 5, y), b = rowMean(y, y + 5);
    if (!a || !b) continue;
    const d = d2(a, b);
    if (d > best) { best = d; bestY = y; }
  }
  if (bestY > 0 && best > 15 ** 2) waist = bestY;
  return { shoulders, waist };
}

type Group = { rgb: [number, number, number]; lab: Lab; share: number; name: string; members: number[]; /** peso na cabeça, em cima e embaixo */ bands: [number, number, number] };

/** Agrupa os tons dos pixels escolhidos e devolve as cores (já com nome), da maior para a menor. */
function colorsOf(p: Prepared, pick: (i: number, x: number, y: number) => boolean, centerWeight: boolean, band: (y: number) => 0 | 1 | 2 = () => 1) {
  const { W, H, lab, rgb } = p;
  const pts: Lab[] = [], w: number[] = [], idx: number[] = [], ys: number[] = [];
  const cx = W * 0.5, cy = H * 0.55, sx = W * 0.4, sy = H * 0.42;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (!pick(i, x, y)) continue;
    let wt = centerWeight ? Math.exp(-(((x - cx) / sx) ** 2 + ((y - cy) / sy) ** 2) / 2) : 1;
    if (!p.bgRemoved) wt *= wt; // sem fundo removido, confia mais no centro
    if (isSkin(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2])) wt *= 0.15;
    if (wt < 0.02) continue;
    pts.push(lab[i]); w.push(wt); idx.push(i); ys.push(y);
  }
  if (pts.length < 20) return { groups: [] as Group[], centers: [] as Lab[], toGroup: [] as number[] };

  const { centers, assign } = kmeans(pts, w, Math.min(5, pts.length));
  const acc = centers.map(() => ({ w: 0, r: 0, g: 0, b: 0, lw: 0, skin: 0, bands: [0, 0, 0] as [number, number, number] }));
  let total = 0;
  for (let q = 0; q < pts.length; q++) {
    const a = acc[assign[q]], i = idx[q];
    a.w += w[q]; total += w[q]; a.bands[band(ys[q])] += w[q];
    if (isSkin(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2])) a.skin += w[q];
    // tom do grupo: média da metade mais iluminada, para a sombra do tecido não escurecer a cor
    if (pts[q][0] >= centers[assign[q]][0] - 1) {
      a.r += rgb[i * 3] * w[q]; a.g += rgb[i * 3 + 1] * w[q]; a.b += rgb[i * 3 + 2] * w[q]; a.lw += w[q];
    }
  }
  // grupo formado quase só por pele: só vale se for muito grande (peça nude)
  const raw = acc.map((a, j) => ({ j, a }))
    .filter(({ a }) => a.w > 0 && a.lw > 0 && (a.skin / a.w < 0.35 || a.w / total > 0.5))
    .sort((x, y) => y.a.w - x.a.w);

  // junta tons do mesmo tecido (claro e sombra) e tons com o mesmo nome
  const groups: Group[] = [];
  const toGroup = centers.map(() => -1);
  for (const { j, a } of raw) {
    const c: [number, number, number] = [a.r / a.lw, a.g / a.lw, a.b / a.lw];
    const l = rgbToLab(...(c.map(Math.round) as [number, number, number]));
    const name = suggestColorName(toHex(...c));
    const gi = groups.findIndex((m) => m.name === name
      || (0.35 * (m.lab[0] - l[0])) ** 2 + (m.lab[1] - l[1]) ** 2 + (m.lab[2] - l[2]) ** 2 < 9 ** 2);
    if (gi >= 0) { const g = groups[gi]; g.share += a.w / total; g.members.push(j); toGroup[j] = gi; a.bands.forEach((v, k) => (g.bands[k] += v)); }
    else { toGroup[j] = groups.length; groups.push({ rgb: c, lab: l, share: a.w / total, name, members: [j], bands: [...a.bands] as [number, number, number] }); }
  }
  const sum = groups.reduce((s, m) => s + m.share, 0) || 1;
  groups.forEach((g) => (g.share /= sum));
  return { groups, centers, toGroup };
}

const toDetected = (groups: Group[], minShare: number, max: number): DetectedColor[] =>
  groups.map((g) => ({ hex: toHex(...g.rgb), name: g.name, share: g.share }))
    .filter((m, i) => i === 0 || m.share >= minShare)
    .slice(0, max);

/** Mantém só os pedaços grandes da máscara (tira pontinhos soltos). */
function keepBigParts(mask: Uint8Array, W: number, H: number) {
  const seen = new Int32Array(W * H).fill(-1);
  const parts: number[][] = [];
  for (let s = 0; s < W * H; s++) {
    if (!mask[s] || seen[s] >= 0) continue;
    const list = [s]; seen[s] = parts.length;
    for (let k = 0; k < list.length; k++) {
      const i = list[k], x = i % W;
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) {
        if (j >= 0 && j < W * H && mask[j] && seen[j] < 0) { seen[j] = parts.length; list.push(j); }
      }
    }
    parts.push(list);
  }
  const biggest = Math.max(0, ...parts.map((p) => p.length));
  const out = new Uint8Array(W * H);
  for (const p of parts) if (p.length >= biggest * 0.15) for (const i of p) out[i] = 1;
  return out;
}

export type Detection = {
  /** cores da peça à venda */ main: DetectedColor[];
  /** outras cores na foto (outra peça do look) */ others: DetectedColor[];
  /** área da peça analisada, em W×H, para desenhar o contorno na foto */ mask: Uint8Array;
  W: number; H: number;
  /** true quando achou a pessoa e separou a parte do corpo */ anchored: boolean;
};

/**
 * Descobre a cor da peça à venda numa foto.
 * 1. Remove o fundo (cor das bordas).
 * 2. Acha cabeça, ombros e cintura.
 * 3. Agrupa os tons do corpo (pele pesa pouco) e cada tom fica com a parte do corpo onde está a maior parte dele:
 *    a blusa fica com "cima", o short com "baixo", o cabelo com a cabeça (e é ignorado).
 * Os tons da outra parte do corpo viram "outras cores na foto".
 */
export function analyzePixels(data: Uint8ClampedArray, W: number, H: number, part: GarmentPart = "full"): Detection {
  const p = prepare(data, W, H);
  const r = analyzePrepared(p, part, bodyBands(p));
  // não achou a peça na parte do corpo esperada (close, pose diferente…): analisa a foto toda
  return r.main.length ? r : analyzePrepared(p, part, null);
}

function analyzePrepared(p: Prepared, part: GarmentPart, body: { shoulders: number; waist: number } | null): Detection {
  const { W, H } = p;
  const band = (y: number): 0 | 1 | 2 => (!body ? 1 : y < body.shoulders ? 0 : y < body.waist ? 1 : 2);
  const res = colorsOf(p, (i) => !!p.fg[i], !body, band);

  const home = (g: Group) => { const b = g.bands; return b[0] >= b[1] && b[0] >= b[2] ? 0 : b[1] >= b[2] ? 1 : 2; };
  // um tom vale para a parte do corpo onde está pelo menos 35% dele (conjunto da mesma cor vale para as duas)
  const wanted = (g: Group) => {
    if (!body) return true;
    if (home(g) === 0) return false;
    const [, t, b] = g.bands, sum = t + b || 1;
    return part === "top" ? t / sum >= 0.35 : part === "bottom" ? b / sum >= 0.35 : true;
  };
  const renorm = (gs: Group[]) => { const t = gs.reduce((s, g) => s + g.share, 0) || 1; return gs.map((g) => ({ ...g, share: g.share / t })); };
  const mainGroups = renorm(res.groups.filter(wanted));
  const main = toDetected(mainGroups, 0.14, 3);

  let others: DetectedColor[] = [];
  if (body && part !== "full") {
    const bodyTotal = res.groups.filter((g) => home(g) !== 0).reduce((s, g) => s + g.share, 0) || 1;
    const taken = new Set(main.map((m) => m.name));
    others = res.groups
      .filter((g) => home(g) !== 0 && !wanted(g) && !taken.has(g.name) && g.share / bodyTotal >= 0.12)
      .slice(0, 2).map((g) => ({ hex: toHex(...g.rgb), name: g.name, share: g.share / bodyTotal }));
  }

  // contorno: pixels da pessoa que ficam no tom principal da peça
  let mask = new Uint8Array(W * H);
  const top = mainGroups[0] ? res.groups.findIndex((g) => g.name === mainGroups[0].name) : -1;
  if (top >= 0) {
    // com o corpo achado, o contorno fica só na faixa da peça (tira bolsa ou sapato da mesma cor)
    const m = Math.round(H * 0.04);
    const [r0, r1] = !body || part === "full" ? [0, H] : part === "top" ? [body.shoulders - m, body.waist + m] : [body.waist - m, H];
    for (let i = 0; i < W * H; i++) {
      const y = (i / W) | 0;
      if (!p.fg[i] || y < r0 || y >= r1) continue;
      let bj = 0, bd = Infinity;
      res.centers.forEach((c, j) => { const d = d2(p.lab[i], c); if (d < bd) { bd = d; bj = j; } });
      if (res.toGroup[bj] === top) mask[i] = 1;
    }
    mask = keepBigParts(mask, W, H);
  }
  return { main, others, mask, W, H, anchored: !!body };
}

/**
 * Toque na peça: a partir do ponto tocado (0 a 1), cresce a área de cor parecida e tira a cor média
 * da parte mais iluminada. Serve para quando a detecção automática pegou a peça errada.
 */
export function pickAtPixels(data: Uint8ClampedArray, W: number, H: number, fx: number, fy: number) {
  const N = W * H;
  const lab: Lab[] = new Array(N);
  for (let i = 0; i < N; i++) lab[i] = rgbToLab(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
  const sx = Math.min(W - 1, Math.max(0, Math.floor(fx * W))), sy = Math.min(H - 1, Math.max(0, Math.floor(fy * H)));
  // cor de partida: média 3x3 em volta do toque
  const seed: Lab = [0, 0, 0]; let n = 0;
  for (let y = sy - 1; y <= sy + 1; y++) for (let x = sx - 1; x <= sx + 1; x++) {
    if (x < 0 || y < 0 || x >= W || y >= H) continue;
    const l = lab[y * W + x]; seed[0] += l[0]; seed[1] += l[1]; seed[2] += l[2]; n++;
  }
  seed[0] /= n; seed[1] /= n; seed[2] /= n;
  const mask = new Uint8Array(N);
  const start = sy * W + sx;
  const queue = [start]; mask[start] = 1;
  while (queue.length) {
    const i = queue.pop()!;
    const x = i % W;
    for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) {
      if (j < 0 || j >= N || mask[j]) continue;
      // passos pequenos acompanham a sombra; o limite total impede de vazar para outra peça
      const l = lab[j], o = lab[i];
      const step = (0.5 * (l[0] - o[0])) ** 2 + (l[1] - o[1]) ** 2 + (l[2] - o[2]) ** 2;
      const far = (0.4 * (l[0] - seed[0])) ** 2 + (l[1] - seed[1]) ** 2 + (l[2] - seed[2]) ** 2;
      if (step < 4 ** 2 && far < 14 ** 2) { mask[j] = 1; queue.push(j); }
    }
  }
  const idx: number[] = [];
  for (let i = 0; i < N; i++) if (mask[i]) idx.push(i);
  const meanL = idx.reduce((s, i) => s + lab[i][0], 0) / idx.length;
  let r = 0, g = 0, b = 0, c = 0;
  for (const i of idx) {
    if (idx.length > 8 && lab[i][0] < meanL - 1) continue;
    r += data[i * 4]; g += data[i * 4 + 1]; b += data[i * 4 + 2]; c++;
  }
  const hex = toHex(r / c, g / c, b / c);
  return { hex, name: suggestColorName(hex), mask, W, H };
}

// ---------- carregar a foto ----------

const pixelCache = new Map<string, Promise<{ data: Uint8ClampedArray; W: number; H: number }>>();

function loadPixels(src: string) {
  let p = pixelCache.get(src);
  if (!p) {
    p = (async () => {
      const img = await loadImage(src);
      const scale = Math.min(1, 140 / Math.max(img.naturalWidth, img.naturalHeight));
      const W = Math.max(1, Math.round(img.naturalWidth * scale)), H = Math.max(1, Math.round(img.naturalHeight * scale));
      const c = document.createElement("canvas");
      c.width = W; c.height = H;
      const ctx = c.getContext("2d", { willReadFrequently: true })!;
      ctx.drawImage(img, 0, 0, W, H);
      return { data: ctx.getImageData(0, 0, W, H).data, W, H };
    })();
    p.catch(() => pixelCache.delete(src));
    pixelCache.set(src, p);
  }
  return p;
}

const cache = new Map<string, Promise<Detection>>();

/** Cor da peça à venda numa foto (URL do site ou blob: de arquivo escolhido). Resultado fica em cache. */
export function detectGarmentColors(src: string, part: GarmentPart = "full"): Promise<Detection> {
  const key = part + "|" + src;
  let p = cache.get(key);
  if (!p) {
    p = loadPixels(src).then(({ data, W, H }) => analyzePixels(data, W, H, part));
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return p;
}

/** Toque na foto (posição de 0 a 1). */
export async function pickGarmentAt(src: string, fx: number, fy: number) {
  const { data, W, H } = await loadPixels(src);
  return pickAtPixels(data, W, H, fx, fy);
}
