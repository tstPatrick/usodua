/** Reduz a foto no navegador antes de enviar (WebP de alta qualidade). Usada na foto de capa da loja. */
export async function resizeImage(file: File, max = 2400, quality = 0.92): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Falha ao processar a imagem"))), "image/webp", quality),
  );
}

/** Lado maior mínimo para a foto ficar nítida na página do produto. */
export const MIN_GOOD_SIDE = 1000;
const MAX_SIDE = 2400;
const MAX_BYTES = 7.5 * 1024 * 1024; // limite do armazenamento é 8 MB

export type PreparedImage = { blob: Blob; type: string; ext: string; width: number; height: number };

/**
 * Prepara a foto da peça para envio na melhor qualidade possível:
 * - JPG ou WebP com até 2400 px vão como estão (sem recomprimir, sem perder nada);
 * - fotos maiores, PNG ou arquivos pesados demais viram WebP 92% com até 2400 px.
 * width/height são do arquivo original, para avisar quando a foto é pequena.
 */
export async function prepareImage(file: File): Promise<PreparedImage> {
  const bitmap = await createImageBitmap(file);
  const width = bitmap.width, height = bitmap.height;
  const keep = Math.max(width, height) <= MAX_SIDE && file.size <= MAX_BYTES
    && (file.type === "image/jpeg" || file.type === "image/webp");
  if (keep) {
    bitmap.close();
    return { blob: file, type: file.type, ext: file.type === "image/jpeg" ? "jpg" : "webp", width, height };
  }
  bitmap.close();
  const blob = await resizeImage(file, MAX_SIDE, 0.92);
  return { blob, type: "image/webp", ext: "webp", width, height };
}
