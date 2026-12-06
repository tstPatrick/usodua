"use client";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { resizeImage } from "@/lib/image";
import type { Settings } from "@/lib/types";
import DistanceShipping from "@/components/admin/DistanceShipping";
import ExchangePolicyEditor from "@/components/admin/ExchangePolicyEditor";

export default function ConfigPage() {
  const supabase = createClient();
  const [s, setS] = useState<Settings | null>(null);
  const [msg, setMsg] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => { createClient().from("store_settings").select("*").single().then(({ data }) => setS(data)); }, []);
  if (!s) return <p className="text-muted">Carregando…</p>;
  const set = (k: keyof Settings, v: string | number | boolean | null) => setS((prev) => (prev ? { ...prev, [k]: v } : prev));

  async function uploadHero(file?: File) {
    if (!file) return;
    setMsg("Enviando imagem…");
    const blob = await resizeImage(file, 2000);
    const path = `banner/${Date.now()}.webp`;
    const { error } = await supabase.storage.from("produtos").upload(path, blob, { contentType: "image/webp" });
    if (error) return setMsg(`Erro: ${error.message}`);
    set("hero_image_url", supabase.storage.from("produtos").getPublicUrl(path).data.publicUrl);
    setMsg("Imagem enviada. Clique em Salvar.");
  }

  async function save() {
    setSaving(true);
    if (!String(s!.delivery_days ?? "").trim()) { setSaving(false); return setMsg("Informe o prazo de entrega."); }
    if (!s!.label_title?.trim() || !s!.label_message?.trim()) { setSaving(false); return setMsg("Preencha o título e o texto da etiqueta."); }
    if (!s!.exchange_deadline?.trim() || !s!.exchange_policy?.trim()) { setSaving(false); return setMsg("Preencha o prazo e o texto da política de trocas."); }
    const dec = (v: unknown) => Number(String(v ?? "").replace(",", "."));
    const shipMax = s!.ship_max === null || String(s!.ship_max).trim() === "" ? null : dec(s!.ship_max);
    if ([s!.ship_base, s!.ship_per_km, s!.ship_min].some((v) => !(dec(v) >= 0)) || (shipMax !== null && !(shipMax >= 0))) {
      setSaving(false); return setMsg("Confira os valores do frete por distância.");
    }
    const { error } = await supabase.from("store_settings").update({
      ...s, pix_discount: Number(s!.pix_discount), free_shipping_min: Number(s!.free_shipping_min),
      flat_shipping: Number(s!.flat_shipping), max_installments: Number(s!.max_installments),
      ship_base: dec(s!.ship_base), ship_per_km: dec(s!.ship_per_km), ship_min: dec(s!.ship_min), ship_max: shipMax,
    }).eq("id", 1);
    setSaving(false);
    setMsg(error ? `Erro: ${error.message}` : "Configurações salvas.");
  }

  return (
    <div className="flex flex-col gap-6 max-w-3xl">
      <h1 className="h-serif text-4xl">Configurações da loja</h1>
      <section className="card p-5 grid sm:grid-cols-2 gap-4">
        <h2 className="sm:col-span-2 font-semibold text-wine">Vendas e frete</h2>
        <label><span className="label">Desconto no Pix (%)</span><input className="input" inputMode="decimal" value={Math.round(Number(s.pix_discount) * 1000) / 10} onChange={(e) => set("pix_discount", Number(e.target.value.replace(",", ".")) / 100)} /></label>
        <label><span className="label">Parcelas sem juros (máx.)</span><input className="input" inputMode="numeric" value={s.max_installments} onChange={(e) => set("max_installments", e.target.value)} /></label>
        <label><span className="label">Frete grátis a partir de (R$)</span><input className="input" inputMode="decimal" value={s.free_shipping_min} onChange={(e) => set("free_shipping_min", e.target.value)} /></label>
        <label><span className="label">Frete fixo (R$)</span><input className="input" inputMode="decimal" value={s.flat_shipping} onChange={(e) => set("flat_shipping", e.target.value)} />
          <span className="text-xs text-muted">Usado quando o frete por distância está desligado ou não consegue localizar o CEP.</span></label>
        <label className="sm:col-span-2"><span className="label">Prazo de entrega</span><input className="input" maxLength={60} value={s.delivery_days ?? ""} onChange={(e) => set("delivery_days", e.target.value)} placeholder="1 a 3 dias úteis" />
          <span className="text-xs text-muted">Aparece no cálculo de frete e no checkout. Ex.: “1 a 3 dias úteis” ou “entrega no mesmo dia”.</span></label>
      </section>
      <DistanceShipping s={s} set={set} />
      <section className="card p-5 flex flex-col gap-4">
        <h2 className="font-semibold text-wine">Página inicial</h2>
        <label><span className="label">Faixa de avisos (topo)</span><input className="input" value={s.announcement} onChange={(e) => set("announcement", e.target.value)} /></label>
        <div className="grid sm:grid-cols-2 gap-4">
          <label><span className="label">Texto pequeno do banner</span><input className="input" value={s.hero_kicker} onChange={(e) => set("hero_kicker", e.target.value)} /></label>
          <label><span className="label">Título do banner</span><input className="input" value={s.hero_title} onChange={(e) => set("hero_title", e.target.value)} /></label>
        </div>
        <label><span className="label">Texto do banner</span><textarea className="input h-20 py-2" value={s.hero_text} onChange={(e) => set("hero_text", e.target.value)} /></label>
        <div className="flex items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={s.hero_image_url || "/img/hero.jpg"} alt="Imagem atual do banner" className="w-40 h-24 object-cover rounded-xl" />
          <label className="btn-outline cursor-pointer">Trocar imagem do banner<input type="file" accept="image/*" className="sr-only" onChange={(e) => uploadHero(e.target.files?.[0])} /></label>
        </div>
      </section>
      <section className="card p-5 grid sm:grid-cols-3 gap-4">
        <h2 className="sm:col-span-3 font-semibold text-wine">Contato</h2>
        <label><span className="label">WhatsApp (com DDD)</span><input className="input" value={s.whatsapp ?? ""} onChange={(e) => set("whatsapp", e.target.value || null)} placeholder="11999999999" /></label>
        <label><span className="label">Instagram</span><input className="input" value={s.instagram ?? ""} onChange={(e) => set("instagram", e.target.value || null)} placeholder="@dua" /></label>
        <label><span className="label">E-mail</span><input className="input" value={s.contact_email ?? ""} onChange={(e) => set("contact_email", e.target.value || null)} /></label>
      </section>
      <ExchangePolicyEditor s={s} set={set} />
      <section className="card p-5 flex flex-col gap-4">
        <div>
          <h2 className="font-semibold text-wine">Etiqueta de envio</h2>
          <p className="text-xs text-muted">Mensagem impressa ao lado do QR code do Instagram. Dá para mudar em cada etiqueta antes de imprimir.</p>
        </div>
        <label><span className="label">Título</span><input className="input" maxLength={60} value={s.label_title ?? ""} onChange={(e) => set("label_title", e.target.value)} /></label>
        <label><span className="label">Texto</span><textarea className="input h-20 py-2" maxLength={160} value={s.label_message ?? ""} onChange={(e) => set("label_message", e.target.value)} /></label>
        <label className="sm:max-w-xs"><span className="label">Impressora</span>
          <select className="input" value={s.label_format ?? "termica"} onChange={(e) => set("label_format", e.target.value)}>
            <option value="termica">Térmica de etiqueta (10×15 cm)</option>
            <option value="a4">Comum, folha A4 (4 por folha)</option>
          </select></label>
      </section>
      <div className="flex items-center gap-4">
        <button className="btn-primary" onClick={save} disabled={saving}>{saving ? "Salvando…" : "Salvar"}</button>
        {msg && <p role="status" className="text-sm text-muted">{msg}</p>}
      </div>
    </div>
  );
}
