"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { createClient } from "@/lib/supabase/client";
import { instagramUrl, type LabelData } from "@/lib/label-shared";
import type { LabelFormat } from "@/lib/types";

type Props = {
  labels: LabelData[];
  defaults: { title: string; message: string; format: LabelFormat; instagram: string | null; exchange: string | null };
};

const FIELDS: { k: keyof LabelData; label: string; full?: boolean; mode?: "tel" }[] = [
  { k: "name", label: "Nome de quem recebe", full: true },
  { k: "street", label: "Endereço", full: true },
  { k: "district", label: "Bairro" },
  { k: "city", label: "Cidade e CEP" },
  { k: "phone", label: "Telefone", mode: "tel" },
  { k: "reference", label: "Complemento ou ponto de referência" },
];

export default function LabelEditor({ labels: initial, defaults }: Props) {
  const [labels, setLabels] = useState(initial);
  const [sel, setSel] = useState(0);
  const [title, setTitle] = useState(defaults.title);
  const [message, setMessage] = useState(defaults.message);
  const [showQr, setShowQr] = useState(!!defaults.instagram);
  const [showSwap, setShowSwap] = useState(!!defaults.exchange);
  const [format, setFormat] = useState<LabelFormat>(defaults.format);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [site, setSite] = useState("");
  useEffect(() => { setSite(window.location.host); }, []);

  const handle = defaults.instagram ? `@${defaults.instagram.replace(/^@/, "").trim()}` : "";
  const cur = labels[sel];
  const edit = (k: keyof LabelData, v: string) => setLabels((ls) => ls.map((l, i) => (i === sel ? { ...l, [k]: v } : l)));
  const changed = JSON.stringify(labels) !== JSON.stringify(initial);

  async function download() {
    setBusy(true); setMsg(null);
    try {
      const logo = await fetch("/img/logo-dua-preto.png").then((r) => r.arrayBuffer());
      // A biblioteca de PDF (~190 KB) só é baixada quando a etiqueta é gerada
      const { buildLabelPdf } = await import("@/lib/label");
      const bytes = await buildLabelPdf(labels, { title, message, instagram: defaults.instagram, showQr, site, format, exchange: showSwap ? defaults.exchange : null }, logo);
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = labels.length === 1 ? `etiqueta-pedido-${labels[0].number}.pdf` : `etiquetas-dua-${labels.length}-pedidos.pdf`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      setMsg({ ok: true, text: "PDF baixado. Abra o arquivo e imprima." });
    } catch (e) {
      setMsg({ ok: false, text: `Não foi possível gerar o PDF: ${(e as Error).message}` });
    } finally { setBusy(false); }
  }

  async function saveDefaults() {
    const { error } = await createClient().from("store_settings").update({ label_title: title, label_message: message, label_format: format }).eq("id", 1);
    setMsg(error ? { ok: false, text: `Erro: ${error.message}` } : { ok: true, text: "Mensagem e formato salvos como padrão." });
  }

  return (
    <div className="grid lg:grid-cols-[minmax(0,1fr)_380px] gap-6 items-start">
      <div className="flex flex-col gap-5 min-w-0">
        {labels.length > 1 && (
          <section className="card p-4" aria-label="Pedidos">
            <p className="text-sm text-muted mb-2">{labels.length} etiquetas. Toque num pedido para conferir ou editar.</p>
            <div className="flex flex-wrap gap-2">
              {labels.map((l, i) => (
                <button key={l.key} type="button" onClick={() => setSel(i)} aria-pressed={i === sel}
                  className={`h-10 px-4 rounded-full border text-sm ${i === sel ? "bg-wine text-white border-wine" : "bg-white text-wine border-[#ebc9d2]"}`}>
                  #{l.number} · {l.name.split(" ")[0]}
                </button>
              ))}
            </div>
          </section>
        )}

        <section className="card p-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="h-serif text-2xl text-wine mr-auto">Endereço · pedido #{cur.number}</h2>
            {changed && (
              <button type="button" className="text-sm text-rose-dark underline" onClick={() => setLabels((ls) => ls.map((l, i) => (i === sel ? initial[i] : l)))}>
                Voltar aos dados do pedido
              </button>
            )}
          </div>
          <p className="text-sm text-muted -mt-2">Já vem preenchido com o pedido. O que você mudar aqui vale só para a etiqueta.</p>
          <div className="grid sm:grid-cols-2 gap-4">
            {FIELDS.map((f) => (
              <label key={f.k} className={f.full ? "sm:col-span-2" : ""}>
                <span className="label">{f.label}</span>
                <input className="input" inputMode={f.mode} value={String(cur[f.k])} onChange={(e) => edit(f.k, e.target.value)} />
              </label>
            ))}
          </div>
        </section>

        <section className="card p-5 flex flex-col gap-4">
          <h2 className="h-serif text-2xl text-wine">Mensagem do Instagram</h2>
          {!handle && <p className="text-sm rounded-xl bg-[#fff6e5] border border-[#f2d39a] text-[#6b4a12] px-3 py-2">Cadastre o Instagram da loja em <Link className="underline" href="/admin/configuracoes">Configurações</Link> para o QR code aparecer.</p>}
          <label><span className="label">Título</span><input className="input" maxLength={60} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
          <label><span className="label">Texto</span><textarea className="input h-20 py-2" maxLength={160} value={message} onChange={(e) => setMessage(e.target.value)} /></label>
          <label className="flex items-center gap-3 text-[15px]">
            <input type="checkbox" className="w-5 h-5 accent-[#b04f6b]" checked={showQr && !!handle} disabled={!handle} onChange={(e) => setShowQr(e.target.checked)} />
            Mostrar o QR code do Instagram {handle && <span className="text-muted">({handle})</span>}
          </label>
          <label className="flex items-center gap-3 text-[15px]">
            <input type="checkbox" className="w-5 h-5 accent-[#b04f6b]" checked={showSwap && !!defaults.exchange} disabled={!defaults.exchange} onChange={(e) => setShowSwap(e.target.checked)} />
            Mostrar a faixa “Troca fácil” {defaults.exchange && <span className="text-muted">({defaults.exchange})</span>}
          </label>
          <p className="text-xs text-muted -mt-2">A mensagem vale para todas as etiquetas deste PDF.</p>
        </section>

        <section className="card p-5 flex flex-col gap-3">
          <h2 className="h-serif text-2xl text-wine">Impressora</h2>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Formato">
            {([["termica", "Térmica 10×15"], ["a4", "Folha A4 (4 por folha)"]] as const).map(([k, v]) => (
              <button key={k} type="button" aria-pressed={format === k} onClick={() => setFormat(k)}
                className={`h-11 px-4 rounded-full border text-sm ${format === k ? "bg-wine text-white border-wine" : "bg-white text-wine border-[#ebc9d2]"}`}>{v}</button>
            ))}
          </div>
          <p className="text-sm text-muted">{format === "termica" ? "Uma etiqueta por página, no tamanho da etiqueta adesiva de 10×15 cm." : "Até 4 etiquetas por folha A4, com linha de corte. Imprima em tamanho real (100%)."}</p>
        </section>

        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn-primary" onClick={download} disabled={busy}>{busy ? "Gerando…" : labels.length > 1 ? `Baixar PDF com ${labels.length} etiquetas` : "Baixar PDF da etiqueta"}</button>
          <button type="button" className="btn-outline" onClick={saveDefaults}>Salvar mensagem e formato como padrão</button>
          {msg && <p role="status" className={`text-sm ${msg.ok ? "text-[#1d5b22]" : "text-red-700"}`}>{msg.text}</p>}
        </div>
      </div>

      <div className="lg:sticky lg:top-6 order-first lg:order-none">
        <div className="rounded-2xl p-5 flex justify-center bg-[repeating-linear-gradient(45deg,#f3e6ea_0_10px,#f7ecef_10px_20px)]">
          <LabelPreview d={cur} title={title} message={message} handle={handle} qr={showQr && !!handle} site={site} exchange={showSwap ? defaults.exchange : null} />
        </div>
        <p className="text-center text-xs text-muted mt-2">Prévia · 10 × 15 cm · preto e branco</p>
      </div>
    </div>
  );
}

function LabelPreview({ d, title, message, handle, qr, site, exchange }: { d: LabelData; title: string; message: string; handle: string; qr: boolean; site: string; exchange: string | null }) {
  const svg = useMemo(() => {
    if (!qr || !handle) return null;
    const m = QRCode.create(instagramUrl(handle), { errorCorrectionLevel: "M" }).modules;
    let p = "";
    for (let r = 0; r < m.size; r++) for (let c = 0; c < m.size; c++) if (m.get(r, c)) p += `M${c + 1} ${r + 1}h1v1h-1z`;
    return { size: m.size + 2, p };
  }, [qr, handle]);

  return (
    <div className="w-full max-w-[320px] aspect-[10/15] bg-white text-[#111] rounded-md shadow-[0_0_0_1px_rgba(0,0,0,.08)] p-4 flex flex-col gap-2 text-[12px] leading-snug overflow-hidden" aria-label="Prévia da etiqueta">
      <div className="flex items-center justify-between gap-2 border-b-2 border-[#111] pb-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/img/logo-dua-preto.png" alt="DUA" className="h-9 w-auto" />
        <span className="text-[9px] font-semibold truncate">{site}</span>
      </div>
      <div className="min-w-0">
        <div className="text-[8px] font-semibold tracking-wider">PARA</div>
        <div className="text-[17px] font-semibold leading-tight break-words">{d.name}</div>
        <div className="text-[12.5px] break-words">{d.street}</div>
        <div className="text-[12.5px] break-words">{d.city}</div>
        {d.district.trim() && <span className="inline-block bg-[#111] text-white font-semibold uppercase text-[12px] px-2 py-0.5 rounded-sm mt-1">{d.district}</span>}
        {d.phone.trim() && <div className="mt-1.5">Tel. {d.phone}</div>}
        {d.reference.trim() && <div className="break-words">Ref.: {d.reference}</div>}
      </div>
      <div className="mt-auto border-2 border-[#111] rounded-lg p-2.5 flex items-center gap-2.5">
        {svg && (
          <svg viewBox={`0 0 ${svg.size} ${svg.size}`} className="w-[92px] h-[92px] shrink-0" shapeRendering="crispEdges" aria-label="QR code do Instagram">
            <rect width={svg.size} height={svg.size} fill="#fff" /><path d={svg.p} fill="#111" />
          </svg>
        )}
        <div className="min-w-0">
          <b className="block text-[13px] leading-tight break-words">{title}</b>
          <p className="text-[10.5px] mt-1 break-words">{message}</p>
          {handle && <p className="font-semibold text-[12px] mt-1.5">{handle}</p>}
        </div>
      </div>
      {exchange && (
        <div className="bg-[#111] text-white rounded-md px-2.5 py-1.5 flex items-center gap-2">
          <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5" /></svg>
          <div className="min-w-0">
            <b className="block text-[11px] tracking-wide uppercase truncate">Troca fácil em {exchange}</b>
            <span className="block text-[8.5px] truncate">Pedido #{d.number} · {site}/trocas</span>
          </div>
        </div>
      )}
      <div className="flex justify-between border-t border-dashed border-[#999] pt-1.5 text-[9px]">
        <span><b>DE:</b> DUA · Salvador, BA</span><span>Obrigada pela compra!</span>
      </div>
    </div>
  );
}
