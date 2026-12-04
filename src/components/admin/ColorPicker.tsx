"use client";
import { useEffect, useRef, useState } from "react";

import { FASHION_COLORS, HEX_RE, suggestColorName, toHex } from "@/lib/colors";
import { detectGarmentColors, pickGarmentAt, PART_LABEL, PART_SHORT, type Detection, type GarmentPart } from "@/lib/colorDetect";

export { FASHION_COLORS, suggestColorName };

type EyeDropperCtor = new () => { open: () => Promise<{ sRGBHex: string }> };

type Props = {
  hex: string;
  name: string;
  /** Fotos do produto (URLs) para pegar a cor com o conta-gotas. */
  photos: string[];
  /** Texto do botão para leitores de tela. */
  label: string;
  onPick: (v: { hex: string; name: string }) => void;
  size?: "sm" | "md";
  /** Parte do corpo da peça à venda, para a detecção automática ignorar o resto do look. */
  part?: GarmentPart;
  /** "button": amostra + texto "Ajustar tom" (usado nos blocos de cor). */
  variant?: "swatch" | "button";
};

export default function ColorPicker({ hex, name, photos, label, onPick, size = "md", part = "full", variant = "swatch" }: Props) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const box = size === "sm" ? "h-9 w-10" : "h-11 w-14";
  return (
    <>
      {variant === "button" ? (
        <button ref={triggerRef} type="button" onClick={() => setOpen(true)} aria-label={label}
          className="h-10 pl-1.5 pr-4 rounded-full border border-[#b04f6b] bg-white text-wine text-sm font-medium flex items-center gap-2 shrink-0 hover:bg-blush">
          <DropperIcon className="w-4 h-4 ml-2" /> Ajustar tom
        </button>
      ) : (
      <button ref={triggerRef} type="button" onClick={() => setOpen(true)} aria-label={label} title="Escolher a cor"
        className={`${box} rounded-xl border border-[#ebc9d2] bg-white p-1 shrink-0 relative group`}>
        <span className="block w-full h-full rounded-lg border border-black/10" style={{ background: hex }} />
        <span aria-hidden className="absolute -right-1.5 -bottom-1.5 w-5 h-5 rounded-full bg-wine text-white grid place-items-center shadow">
          <DropperIcon className="w-3 h-3" />
        </span>
      </button>
      )}
      {open && (
        <PickerDialog initialHex={hex} initialName={name} photos={photos} part={part}
          onClose={() => { setOpen(false); triggerRef.current?.focus(); }}
          onConfirm={(v) => { onPick(v); setOpen(false); triggerRef.current?.focus(); }} />
      )}
    </>
  );
}

function PickerDialog({ initialHex, initialName, photos, part, onClose, onConfirm }: {
  initialHex: string; initialName: string; photos: string[]; part: GarmentPart;
  onClose: () => void; onConfirm: (v: { hex: string; name: string }) => void;
}) {
  const [hex, setHex] = useState(HEX_RE.test(initialHex) ? initialHex.toLowerCase() : "#f2a7be");
  const [hexText, setHexText] = useState(hex);
  const [name, setName] = useState(initialName);
  const [nameTouched, setNameTouched] = useState(!!initialName.trim());
  const [photo, setPhoto] = useState<string | null>(photos[0] ?? null);
  const [localUrl, setLocalUrl] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const dialogRef = useRef<HTMLDivElement>(null);
  const hasEyeDropper = typeof window !== "undefined" && "EyeDropper" in window;
  const suggestion = suggestColorName(hex);

  // Atualiza a cor; o nome acompanha a sugestão enquanto a pessoa não digitar um nome próprio
  function choose(next: string, paletteName?: string) {
    const h = next.toLowerCase();
    setHex(h); setHexText(h); setErr("");
    if (paletteName) { setName(paletteName); setNameTouched(true); }
    else if (!nameTouched) setName(suggestColorName(h));
  }

  useEffect(() => {
    dialogRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [onClose]);

  useEffect(() => () => { if (localUrl) URL.revokeObjectURL(localUrl); }, [localUrl]);

  async function screenDropper() {
    try {
      const Ctor = (window as unknown as { EyeDropper: EyeDropperCtor }).EyeDropper;
      const r = await new Ctor().open();
      choose(r.sRGBHex);
    } catch {
      // a pessoa cancelou com Esc
    }
  }

  const allPhotos = [...(localUrl ? [localUrl] : []), ...photos];

  // cor da peça achada automaticamente na foto escolhida (só a parte do corpo da peça à venda)
  const [auto, setAuto] = useState<{ src: string; det: Detection | null } | null>(null);
  // peça tocada pela pessoa, quando a automática errou
  const [tapped, setTapped] = useState<{ src: string; hex: string; name: string; mask: Uint8Array; W: number; H: number } | null>(null);
  useEffect(() => {
    if (!photo) return;
    let alive = true;
    detectGarmentColors(photo, part).then((det) => { if (alive) setAuto({ src: photo, det }); }).catch(() => { if (alive) setAuto({ src: photo, det: null }); });
    return () => { alive = false; };
  }, [photo, part]);
  const det = auto?.src === photo ? auto.det : undefined; // undefined = analisando
  const tap = tapped?.src === photo ? tapped : null;
  const overlay = tap ?? (det && det.main.length ? det : null);

  function sampleTap(quickHex: string, fx: number, fy: number) {
    choose(quickHex);
    if (!photo) return;
    const src = photo;
    pickGarmentAt(src, fx, fy).then((t) => { setTapped({ src, ...t }); choose(t.hex, t.name); }).catch(() => {});
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/40 grid grid-cols-[minmax(0,1fr)] place-items-end sm:place-items-center p-0 sm:p-6" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="cp-title"
        className="bg-white w-full min-w-0 sm:max-w-2xl max-h-[92vh] overflow-y-auto overflow-x-hidden rounded-t-3xl sm:rounded-3xl shadow-xl outline-none">
        <div className="sticky top-0 bg-white border-b border-line px-5 py-4 flex items-center justify-between z-10">
          <h2 id="cp-title" className="font-semibold text-wine text-lg">Escolher a cor</h2>
          <button type="button" onClick={onClose} aria-label="Fechar" className="w-10 h-10 rounded-full hover:bg-blush text-xl text-wine">×</button>
        </div>

        <div className="p-5 flex flex-col gap-6">
          {/* Cor atual */}
          <div className="flex flex-wrap items-center gap-4">
            <span className="w-20 h-20 rounded-2xl border border-black/10 shadow-inner shrink-0" style={{ background: hex }} aria-hidden />
            <div className="flex flex-col gap-2 flex-1 min-w-0 basis-48">
              <label className="block"><span className="label">Nome da cor</span>
                <input className="input" value={name} onChange={(e) => { setName(e.target.value); setNameTouched(true); }} placeholder={suggestion} />
              </label>
              {suggestion && name.trim().toLowerCase() !== suggestion.toLowerCase() && (
                <button type="button" className="self-start text-sm text-rose-dark underline" onClick={() => { setName(suggestion); setNameTouched(true); }}>
                  Usar o nome sugerido: {suggestion}
                </button>
              )}
            </div>
            <div className="flex items-end gap-2">
              <label className="block"><span className="label">Código</span>
                <input className="input w-28 uppercase font-mono" value={hexText} maxLength={7}
                  onChange={(e) => { const v = e.target.value; setHexText(v); const m = v.match(HEX_RE); if (m) choose("#" + m[1]); }} />
              </label>
              <label className="block"><span className="label">Ajuste</span>
                <input type="color" value={hex} onChange={(e) => choose(e.target.value)} aria-label="Ajuste fino da cor"
                  className="block h-11 w-12 rounded-xl border border-[#ebc9d2] bg-white p-1" />
              </label>
            </div>
          </div>

          {/* Conta-gotas na foto */}
          <section aria-labelledby="cp-foto" className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 id="cp-foto" className="font-semibold text-wine flex items-center gap-2"><DropperIcon className="w-4 h-4" /> Pegar a cor da foto</h3>
              <div className="flex flex-wrap gap-2">
                <label className="btn-outline h-9 px-4 text-sm cursor-pointer">
                  Abrir outra foto
                  <input type="file" accept="image/*" className="sr-only" onChange={(e) => {
                    const f = e.target.files?.[0]; if (!f) return;
                    const u = URL.createObjectURL(f); setLocalUrl(u); setPhoto(u);
                  }} />
                </label>
                {hasEyeDropper && (
                  <button type="button" className="btn-outline h-9 px-4 text-sm" onClick={screenDropper}>Conta-gotas da tela</button>
                )}
              </div>
            </div>
            {allPhotos.length > 1 && (
              <div className="flex gap-2 relative overflow-x-auto pb-1" role="group" aria-label="Fotos do produto">
                {allPhotos.map((u, i) => (
                  <button key={u} type="button" onClick={() => setPhoto(u)} aria-label={`Usar foto ${i + 1}`} aria-pressed={photo === u}
                    className={`w-14 h-16 shrink-0 rounded-lg overflow-hidden border-2 ${photo === u ? "border-wine" : "border-transparent"}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={u} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
            {photo && (
              <div className="rounded-xl bg-blush/70 p-3 flex flex-col gap-2" aria-live="polite">
                {tap ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="text-sm text-wine">Peça tocada:</strong>
                    {[{ hex: tap.hex, name: tap.name }].map((c) => (<button key={c.name} type="button" onClick={() => choose(c.hex, c.name)} aria-pressed={hex === c.hex}
                      className={`h-9 pl-1 pr-3 rounded-full border bg-white flex items-center gap-2 text-sm ${hex === c.hex ? "border-wine ring-1 ring-wine" : "border-[#ebc9d2] hover:border-wine"}`}>
                      <span className="w-7 h-7 rounded-full border border-black/10" style={{ background: c.hex }} aria-hidden />
                      {c.name}
                    </button>))}
                    <button type="button" className="text-sm text-rose-dark underline" onClick={() => setTapped(null)}>Desfazer</button>
                  </div>
                ) : det === undefined ? (
                  <span className="text-sm text-muted">Analisando a foto…</span>
                ) : !det || det.main.length === 0 ? (
                  <span className="text-sm text-muted">Não encontramos uma cor clara. Toque na peça, na foto.</span>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <strong className="text-sm text-wine">{part === "full" ? "Peça" : PART_LABEL[part]}:</strong>
                      {det.main.map((c) => (<button key={c.name} type="button" onClick={() => choose(c.hex, c.name)} aria-pressed={hex === c.hex}
                      className={`h-9 pl-1 pr-3 rounded-full border bg-white flex items-center gap-2 text-sm ${hex === c.hex ? "border-wine ring-1 ring-wine" : "border-[#ebc9d2] hover:border-wine"}`}>
                      <span className="w-7 h-7 rounded-full border border-black/10" style={{ background: c.hex }} aria-hidden />
                      {c.name}
                    </button>))}
                    </div>
                    {det.others.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                        Também na foto (outra peça do look):
                        {det.others.map((c) => (
                          <button key={c.name} type="button" onClick={() => choose(c.hex, c.name)} className="inline-flex items-center gap-1 underline">
                            <span className="w-3 h-3 rounded-full border border-black/15" style={{ background: c.hex }} aria-hidden />{c.name}
                          </button>
                        ))}
                      </div>
                    )}
                    {!det.anchored && part !== "full" && (
                      <p className="text-xs text-muted">Não achamos a {PART_SHORT[part]} do corpo nesta foto, então analisamos a foto toda.</p>
                    )}
                  </>
                )}
                {!tap && det !== undefined && <p className="text-xs text-muted">Não é essa peça? Toque na peça certa, na foto.</p>}
              </div>
            )}
            {photo ? (
              <PhotoSampler key={photo} src={photo} overlay={overlay} onSample={sampleTap} onError={setErr} />
            ) : (
              <p className="text-sm text-muted rounded-xl bg-blush p-4">
                Ainda não há fotos neste produto. Toque em <strong>Abrir outra foto</strong> para escolher uma foto da peça no celular ou computador. A foto serve só para pegar a cor, não é enviada para a loja.
              </p>
            )}
            {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
          </section>

          {/* Paleta */}
          <section aria-labelledby="cp-paleta" className="flex flex-col gap-3">
            <h3 id="cp-paleta" className="font-semibold text-wine">Cores prontas</h3>
            <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
              {FASHION_COLORS.map((c) => (
                <button key={c.name} type="button" onClick={() => choose(c.hex, c.name)} aria-pressed={hex === c.hex}
                  className={`flex flex-col items-center gap-1 rounded-xl p-1.5 text-[11px] leading-tight text-ink hover:bg-blush ${hex === c.hex ? "ring-2 ring-wine" : ""}`}>
                  <span className="w-9 h-9 rounded-full border border-black/10" style={{ background: c.hex }} aria-hidden />
                  {c.name}
                </button>
              ))}
            </div>
          </section>
        </div>

        <div className="sticky bottom-0 bg-white border-t border-line px-5 py-3 flex justify-end gap-2">
          <button type="button" className="btn h-11 px-5 text-wine hover:bg-blush" onClick={onClose}>Cancelar</button>
          <button type="button" className="btn-primary h-11" onClick={() => onConfirm({ hex, name: name.trim() || suggestion })}>Usar esta cor</button>
        </div>
      </div>
    </div>
  );
}

type Overlay = { mask: Uint8Array; W: number; H: number };

/** Foto com conta-gotas e lupa: toque na peça (ou passe o dedo e solte no ponto). A peça analisada fica contornada. */
function PhotoSampler({ src, overlay, onSample, onError }: {
  src: string; overlay: Overlay | null; onSample: (hex: string, fx: number, fy: number) => void; onError: (m: string) => void;
}) {
  const maskRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = maskRef.current;
    if (!c) return;
    const ctx = c.getContext("2d")!;
    if (!overlay) { ctx.clearRect(0, 0, c.width, c.height); return; }
    const { mask, W, H } = overlay;
    // a máscara vem pequena (140 px): amplia com suavização e corta no meio, para o contorno ficar liso
    const small = document.createElement("canvas");
    small.width = W; small.height = H;
    const sm = small.getContext("2d")!;
    const a = sm.createImageData(W, H);
    for (let i = 0; i < W * H; i++) a.data[i * 4 + 3] = mask[i] ? 255 : 0;
    sm.putImageData(a, 0, 0);
    const k = 4, BW = W * k, BH = H * k;
    c.width = BW; c.height = BH;
    ctx.imageSmoothingEnabled = true;
    ctx.clearRect(0, 0, BW, BH);
    ctx.drawImage(small, 0, 0, BW, BH);
    const big = ctx.getImageData(0, 0, BW, BH);
    const inside = new Uint8Array(BW * BH);
    for (let i = 0; i < BW * BH; i++) inside[i] = big.data[i * 4 + 3] > 127 ? 1 : 0;
    const out = ctx.createImageData(BW, BH);
    for (let y = 0; y < BH; y++) for (let x = 0; x < BW; x++) {
      const i = y * BW + x, o = i * 4;
      if (!inside[i]) { out.data[o] = 255; out.data[o + 1] = 255; out.data[o + 2] = 255; out.data[o + 3] = 150; continue; }
      let edge = false;
      for (let dy = -2; dy <= 2 && !edge; dy++) for (let dx = -2; dx <= 2; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= BW || yy >= BH || !inside[yy * BW + xx]) { edge = true; break; }
      }
      if (edge) { out.data[o] = 94; out.data[o + 1] = 26; out.data[o + 2] = 51; out.data[o + 3] = 255; }
    }
    ctx.putImageData(out, 0, 0);
  }, [overlay]);
  const imgRef = useRef<HTMLImageElement>(null);
  const dataRef = useRef<HTMLCanvasElement | null>(null);
  const loupeRef = useRef<HTMLCanvasElement>(null);
  const [hover, setHover] = useState<{ x: number; y: number; hex: string } | null>(null);
  const [ready, setReady] = useState(false);

  function onLoad() {
    const img = imgRef.current!;
    const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.naturalWidth * scale));
    c.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0, c.width, c.height);
    try {
      ctx.getImageData(0, 0, 1, 1);
      dataRef.current = c; setReady(true); onError("");
    } catch {
      onError("Não foi possível ler as cores desta foto. Tente “Abrir outra foto”.");
    }
  }

  function sampleAt(clientX: number, clientY: number) {
    const img = imgRef.current, c = dataRef.current;
    if (!img || !c) return null;
    const r = img.getBoundingClientRect();
    const rx = Math.min(Math.max(clientX - r.left, 0), r.width - 1);
    const ry = Math.min(Math.max(clientY - r.top, 0), r.height - 1);
    const x = Math.floor((rx / r.width) * c.width), y = Math.floor((ry / r.height) * c.height);
    // média de 3x3 pixels, para não pegar um ponto isolado da textura do tecido
    const x0 = Math.max(0, x - 1), y0 = Math.max(0, y - 1);
    const w = Math.min(3, c.width - x0), h = Math.min(3, c.height - y0);
    const d = c.getContext("2d")!.getImageData(x0, y0, w, h).data;
    let rs = 0, gs = 0, bs = 0;
    for (let i = 0; i < d.length; i += 4) { rs += d[i]; gs += d[i + 1]; bs += d[i + 2]; }
    const n = d.length / 4;
    const loupe = loupeRef.current?.getContext("2d");
    if (loupe) {
      loupe.imageSmoothingEnabled = false;
      loupe.clearRect(0, 0, 120, 120);
      loupe.drawImage(c, x - 7, y - 7, 15, 15, 0, 0, 120, 120);
      loupe.strokeStyle = "#fff"; loupe.lineWidth = 2; loupe.strokeRect(52, 52, 16, 16);
      loupe.strokeStyle = "#000"; loupe.lineWidth = 1; loupe.strokeRect(51, 51, 18, 18);
    }
    return { x: rx, y: ry, fx: rx / r.width, fy: ry / r.height, hex: toHex(rs / n, gs / n, bs / n) };
  }

  return (
    <div className="relative self-center select-none max-w-full">
      <div className="relative w-fit max-w-full mx-auto">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={imgRef} src={src} crossOrigin="anonymous" alt="Foto do produto: toque na peça para pegar a cor" onLoad={onLoad} draggable={false}
        className={`block max-h-[50vh] max-w-full rounded-xl ${ready ? "cursor-crosshair" : "opacity-60"}`} style={{ touchAction: "none" }}
        onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); setHover(sampleAt(e.clientX, e.clientY)); }}
        onPointerMove={(e) => { if (e.pointerType === "mouse" || e.buttons) setHover(sampleAt(e.clientX, e.clientY)); }}
        onPointerUp={(e) => { const s = sampleAt(e.clientX, e.clientY); if (s) onSample(s.hex, s.fx, s.fy); if (e.pointerType !== "mouse") setHover(null); }}
        onPointerLeave={(e) => { if (e.pointerType === "mouse") setHover(null); }} />
      <canvas ref={maskRef} aria-hidden className={`pointer-events-none absolute inset-0 w-full h-full rounded-xl transition-opacity ${overlay ? "opacity-100" : "opacity-0"}`} />
      </div>
      <div aria-hidden className="pointer-events-none absolute flex flex-col items-center gap-1 transition-opacity"
        style={{ left: (hover?.x ?? 0) - 60, top: (hover?.y ?? 0) - 160, opacity: hover ? 1 : 0 }}>
        <canvas ref={loupeRef} width={120} height={120} className="w-[120px] h-[120px] rounded-full border-4 shadow-lg bg-white" style={{ borderColor: hover?.hex ?? "#fff" }} />
        <span className="rounded-full bg-wine text-white text-xs font-mono px-2 py-0.5 uppercase">{hover?.hex}</span>
      </div>
      <p className="text-xs text-muted mt-2 text-center">Toque na peça para pegar a cor dela inteira. Para um ponto exato, passe o dedo e solte: a lupa mostra o ponto.</p>
    </div>
  );
}

function DropperIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="m2 22 1-1h3l9-9" /><path d="M3 21v-3l9-9" /><path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z" />
    </svg>
  );
}
