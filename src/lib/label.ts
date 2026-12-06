import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import QRCode from "qrcode";
import type { LabelFormat } from "./types";

/** Dados de uma etiqueta (já editados no painel). */
export type LabelData = {
  key: string; number: number;
  name: string; street: string; district: string; city: string; phone: string; reference: string;
};
export type LabelOptions = {
  title: string; message: string; instagram: string | null; showQr: boolean; site: string; format: LabelFormat;
  /** Prazo de troca (ex.: "7 dias úteis"). Vazio = sem a faixa de trocas. */
  exchange?: string | null;
};

const MM = 72 / 25.4;
export const LABEL_W = 100 * MM; // 10 cm
export const LABEL_H = 150 * MM; // 15 cm
const INK = rgb(0.067, 0.067, 0.067);
const WHITE = rgb(1, 1, 1);
const GRAY = rgb(0.55, 0.55, 0.55);

export const instagramUrl = (handle: string) => `https://instagram.com/${handle.replace(/^@/, "").trim()}`;

/** Remove caracteres que a fonte padrão do PDF não consegue escrever (ex.: emoji). */
function safe(font: PDFFont, text: string) {
  let out = "";
  for (const ch of text.replace(/\s+/g, " ")) {
    try { font.encodeText(ch); out += ch; } catch { /* ignora */ }
  }
  return out.trim();
}

function wrap(font: PDFFont, text: string, size: number, maxW: number, maxLines: number) {
  const words = safe(font, text).split(" ").filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (font.widthOfTextAtSize(t, size) <= maxW || !cur) cur = t;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1];
    while (last && font.widthOfTextAtSize(`${last}…`, size) > maxW) last = last.slice(0, -1);
    kept[maxLines - 1] = `${last.trimEnd()}…`;
    return kept;
  }
  return lines;
}

type Ctx = { page: PDFPage; ox: number; oy: number; s: number; reg: PDFFont; bold: PDFFont };

/** Escreve texto com o topo da linha em `top` (medido a partir do topo da etiqueta). */
function text(c: Ctx, t: string, x: number, top: number, size: number, font: PDFFont, color = INK) {
  c.page.drawText(t, { x: c.ox + x * c.s, y: c.oy + (LABEL_H - top - size * 0.8) * c.s, size: size * c.s, font, color });
}
function rect(c: Ctx, x: number, top: number, w: number, h: number, o: { fill?: ReturnType<typeof rgb>; border?: number; dash?: number[] }) {
  c.page.drawRectangle({
    x: c.ox + x * c.s, y: c.oy + (LABEL_H - top - h) * c.s, width: w * c.s, height: h * c.s,
    color: o.fill, borderColor: o.border ? INK : undefined, borderWidth: o.border ? o.border * c.s : undefined,
    borderDashArray: o.dash,
  });
}
function hline(c: Ctx, x1: number, x2: number, top: number, thick: number, dash?: number[], color = INK) {
  c.page.drawLine({ start: { x: c.ox + x1 * c.s, y: c.oy + (LABEL_H - top) * c.s }, end: { x: c.ox + x2 * c.s, y: c.oy + (LABEL_H - top) * c.s }, thickness: thick * c.s, color, dashArray: dash });
}

function drawLabel(c: Ctx, d: LabelData, o: LabelOptions, logo: PDFImage, qr: boolean[][] | null) {
  const M = 14, W = LABEL_W - 2 * M, R = LABEL_W - M;
  // topo: logo + site
  const lh = 36, lw = (logo.width / logo.height) * lh;
  c.page.drawImage(logo, { x: c.ox + M * c.s, y: c.oy + (LABEL_H - M - lh) * c.s, width: lw * c.s, height: lh * c.s });
  const site = safe(c.bold, o.site);
  let ss = 8;
  while (ss > 5.5 && c.bold.widthOfTextAtSize(site, ss) > W - lw - 10) ss -= 0.25;
  text(c, site, R - c.bold.widthOfTextAtSize(site, ss), M + lh / 2 - ss / 2, ss, c.bold);
  hline(c, M, R, M + lh + 7, 1.6);

  // destinatário
  let y = M + lh + 17;
  text(c, "PARA", M, y, 7.5, c.bold); y += 12;
  for (const l of wrap(c.bold, d.name, 16, W, 2)) { text(c, l, M, y, 16, c.bold); y += 18; }
  y += 2;
  for (const l of wrap(c.reg, d.street, 11.5, W, 3)) { text(c, l, M, y, 11.5, c.reg); y += 14; }
  for (const l of wrap(c.reg, d.city, 11.5, W, 2)) { text(c, l, M, y, 11.5, c.reg); y += 14; }
  const hood = safe(c.bold, d.district.toUpperCase());
  if (hood) {
    y += 3;
    const hw = Math.min(W, c.bold.widthOfTextAtSize(hood, 11) + 12);
    rect(c, M, y - 3, hw, 17, { fill: INK });
    text(c, wrap(c.bold, hood, 11, W - 12, 1)[0], M + 6, y + 1, 11, c.bold, WHITE);
    y += 20;
  }
  y += 4;
  if (d.phone.trim()) { text(c, safe(c.reg, `Tel. ${d.phone}`), M, y, 11, c.reg); y += 14; }
  if (d.reference.trim()) for (const l of wrap(c.reg, `Ref.: ${d.reference}`, 11, W, 3)) { text(c, l, M, y, 11, c.reg); y += 14; }

  // rodapé
  const footTop = LABEL_H - M - 12;
  hline(c, M, R, footTop - 5, 0.8, [3, 2], GRAY);
  text(c, "DE:", M, footTop, 8, c.bold);
  text(c, "DUA · Salvador, BA", M + c.bold.widthOfTextAtSize("DE: ", 8), footTop, 8, c.reg);
  const thanks = "Obrigada pela compra!";
  text(c, thanks, R - c.reg.widthOfTextAtSize(thanks, 8), footTop, 8, c.reg);

  // faixa de trocas
  let above = footTop - 12;
  const ex = o.exchange?.trim() ? safe(c.bold, `TROCA FÁCIL EM ${o.exchange.trim().toUpperCase()}`) : "";
  if (ex) {
    const bandH = 32, bandTop = above - bandH;
    if (bandTop >= y + 6) {
      rect(c, M, bandTop, W, bandH, { fill: INK });
      // ícone: duas setas em círculo
      const ix = M + 13, iy = bandTop + bandH / 2, r = 7;
      const P = (x: number, yy: number) => ({ x: c.ox + x * c.s, y: c.oy + (LABEL_H - yy) * c.s });
      const arc = (a0: number, a1: number) => {
        const n = 10;
        for (let k = 0; k < n; k++) {
          const t0 = a0 + ((a1 - a0) * k) / n, t1 = a0 + ((a1 - a0) * (k + 1)) / n;
          c.page.drawLine({ start: P(ix + r * Math.cos(t0), iy - r * Math.sin(t0)), end: P(ix + r * Math.cos(t1), iy - r * Math.sin(t1)), thickness: 1.4 * c.s, color: WHITE });
        }
      };
      arc(Math.PI * 0.15, Math.PI * 0.95); arc(Math.PI * 1.15, Math.PI * 1.95);
      const head = (a: number, dir: number) => {
        const hx = ix + r * Math.cos(a), hy = iy - r * Math.sin(a);
        const tx = -Math.sin(a) * dir, ty = -Math.cos(a) * dir; // tangente (em coordenadas da etiqueta)
        for (const rot of [0.6, -0.6]) {
          const bx = -(tx * Math.cos(rot) - ty * Math.sin(rot)) * 3.2, by = -(tx * Math.sin(rot) + ty * Math.cos(rot)) * 3.2;
          c.page.drawLine({ start: P(hx, hy), end: P(hx + bx, hy + by), thickness: 1.4 * c.s, color: WHITE });
        }
      };
      head(Math.PI * 0.95, 1); head(Math.PI * 1.95, 1);
      const tx0 = M + 27, tw = W - 33;
      let es = 10.5;
      while (es > 7 && c.bold.widthOfTextAtSize(ex, es) > tw) es -= 0.25;
      text(c, ex, tx0, bandTop + 5, es, c.bold, WHITE);
      const sub = safe(c.reg, `Pedido #${d.number} · ${o.site.replace(/\/$/, "")}/trocas`);
      let ss2 = 8.5;
      while (ss2 > 5.5 && c.reg.widthOfTextAtSize(sub, ss2) > tw) ss2 -= 0.25;
      text(c, sub, tx0, bandTop + 19, ss2, c.reg, WHITE);
      above = bandTop - 8;
    }
  }

  // caixa do Instagram
  const handle = o.instagram ? `@${o.instagram.replace(/^@/, "").trim()}` : "";
  const boxH = 116, boxTop = above - boxH;
  if (boxTop < y + 6) return; // sem espaço: endereço muito longo
  rect(c, M, boxTop, W, boxH, { border: 1.6 });
  let tx = M + 10, tw = W - 20;
  if (qr) {
    const q = 96, n = qr.length, cell = q / n, qx = M + 10, qy = boxTop + (boxH - q) / 2;
    for (let r = 0; r < n; r++) for (let col = 0; col < n; col++) if (qr[r][col]) rect(c, qx + col * cell, qy + r * cell, cell + 0.05, cell + 0.05, { fill: INK });
    tx = qx + q + 10; tw = R - 10 - tx;
  }
  const tl = wrap(c.bold, o.title, 12.5, tw, 2);
  const ml = wrap(c.reg, o.message, 9.5, tw, qr ? 5 : 4);
  const blockH = tl.length * 14.5 + 4 + ml.length * 12 + (handle ? 18 : 0);
  let ty = boxTop + (boxH - blockH) / 2;
  for (const l of tl) { text(c, l, tx, ty, 12.5, c.bold); ty += 14.5; }
  ty += 4;
  for (const l of ml) { text(c, l, tx, ty, 9.5, c.reg); ty += 12; }
  if (handle) text(c, safe(c.bold, handle), tx, ty + 6, 11.5, c.bold);
}

/** Monta o PDF: uma etiqueta de 10×15 cm por página, ou 4 por folha A4. */
export async function buildLabelPdf(labels: LabelData[], o: LabelOptions, logoBytes: ArrayBuffer): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(labels.length === 1 ? `Etiqueta pedido ${labels[0].number}` : "Etiquetas DUA");
  pdf.setCreator("DUA");
  const reg = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const logo = await pdf.embedPng(logoBytes);
  let qr: boolean[][] | null = null;
  if (o.showQr && o.instagram) {
    const m = QRCode.create(instagramUrl(o.instagram), { errorCorrectionLevel: "M" }).modules;
    const pad = 1, n = m.size + 2 * pad;
    qr = Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, col) => {
      const rr = r - pad, cc = col - pad;
      return rr >= 0 && cc >= 0 && rr < m.size && cc < m.size && !!m.get(rr, cc);
    }));
  }

  if (o.format === "termica") {
    for (const d of labels) {
      const page = pdf.addPage([LABEL_W, LABEL_H]);
      drawLabel({ page, ox: 0, oy: 0, s: 1, reg, bold }, d, o, logo, qr);
    }
  } else {
    const PW = 210 * MM, PH = 297 * MM, cw = PW / 2, ch = PH / 2;
    const s = Math.min((cw - 8 * MM) / LABEL_W, (ch - 8 * MM) / LABEL_H);
    for (let i = 0; i < labels.length; i += 4) {
      const page = pdf.addPage([PW, PH]);
      // linhas de corte
      page.drawLine({ start: { x: cw, y: 0 }, end: { x: cw, y: PH }, thickness: 0.5, color: GRAY, dashArray: [4, 4] });
      page.drawLine({ start: { x: 0, y: ch }, end: { x: PW, y: ch }, thickness: 0.5, color: GRAY, dashArray: [4, 4] });
      labels.slice(i, i + 4).forEach((d, k) => {
        const col = k % 2, row = Math.floor(k / 2);
        const ox = col * cw + (cw - LABEL_W * s) / 2;
        const oy = PH - (row + 1) * ch + (ch - LABEL_H * s) / 2;
        drawLabel({ page, ox, oy, s, reg, bold }, d, o, logo, qr);
      });
    }
  }
  return pdf.save();
}
