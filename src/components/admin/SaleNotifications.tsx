"use client";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { sendTestNotification } from "@/app/admin/(painel)/configuracoes/actions";

type Device = { id: string; endpoint: string; label: string | null; created_at: string };
type Msg = { ok: boolean; text: string } | null;

const toKey = (b64: string) => {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

function deviceLabel() {
  const ua = navigator.userAgent;
  const os = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Mac/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : "Computador";
  const br = /Edg\//.test(ua) ? "Edge" : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "navegador";
  const app = window.matchMedia("(display-mode: standalone)").matches ? " (app)" : "";
  return `${os} · ${br}${app}`;
}

/** Configurações › Avisos de venda: ativar o aviso neste aparelho e o e-mail. */
export default function SaleNotifications() {
  const supabase = useMemo(() => createClient(), []);
  const [devices, setDevices] = useState<Device[]>([]);
  const [here, setHere] = useState<string | null>(null); // endpoint deste aparelho, se ativado
  const [support, setSupport] = useState<"ok" | "ios-browser" | "no">("ok");
  const [perm, setPerm] = useState<NotificationPermission | "default">("default");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const [email, setEmail] = useState("");
  const [hasKey, setHasKey] = useState(false);
  const [key, setKey] = useState("");
  const [emailMsg, setEmailMsg] = useState<Msg>(null);

  useEffect(() => {
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
    const ok = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
    setSupport(ok ? "ok" : ios && !standalone ? "ios-browser" : "no");
    if ("Notification" in window) setPerm(Notification.permission);
    supabase.from("push_subscriptions").select("id, endpoint, label, created_at").order("created_at").then(({ data }) => setDevices(data ?? []));
    supabase.rpc("get_notify_email_settings").then(({ data }) => { if (data) { setEmail(data.email ?? ""); setHasKey(!!data.has_key); } });
    if (ok) navigator.serviceWorker.getRegistration("/").then(async (reg) => {
      const sub = await reg?.pushManager.getSubscription();
      if (sub) setHere(sub.endpoint);
    });
  }, [supabase]);

  async function enable() {
    setBusy(true); setMsg(null);
    try {
      const p = await Notification.requestPermission();
      setPerm(p);
      if (p !== "granted") throw new Error("Você não permitiu as notificações. Para ativar, libere as notificações deste site nos ajustes do celular ou do navegador.");
      const { data: pub, error } = await supabase.rpc("get_vapid_public");
      if (error || !pub) throw new Error("Não foi possível ler a chave dos avisos.");
      const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(pub as string) });
      const j = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
      const { data: row, error: e2 } = await supabase.from("push_subscriptions")
        .upsert({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, label: deviceLabel() }, { onConflict: "endpoint" })
        .select("id, endpoint, label, created_at").single();
      if (e2) throw e2;
      setHere(j.endpoint);
      setDevices((d) => [...d.filter((x) => x.endpoint !== j.endpoint), row as Device]);
      setMsg({ ok: true, text: "Pronto! Este aparelho vai receber o aviso de cada venda aprovada. Toque em “Enviar aviso de teste” para conferir." });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally { setBusy(false); }
  }

  async function remove(d: Device) {
    setBusy(true); setMsg(null);
    if (d.endpoint === here) {
      const reg = await navigator.serviceWorker.getRegistration("/");
      await (await reg?.pushManager.getSubscription())?.unsubscribe();
      setHere(null);
    }
    await supabase.from("push_subscriptions").delete().eq("id", d.id);
    setDevices((l) => l.filter((x) => x.id !== d.id));
    setBusy(false);
  }

  async function test() {
    setBusy(true); setMsg(null);
    const r = await sendTestNotification();
    setBusy(false);
    if ("error" in r) return setMsg({ ok: false, text: `Erro: ${r.error}` });
    const parts = [
      r.push.sent ? `aviso enviado para ${r.push.sent} aparelho${r.push.sent === 1 ? "" : "s"}` : devices.length ? "nenhum aparelho recebeu o aviso" : "nenhum aparelho ativado",
      r.email.sent ? `e-mail enviado para ${email || "o e-mail da loja"}` : hasKey ? `e-mail não enviado (${r.email.error})` : "e-mail ainda não configurado",
    ];
    setMsg({ ok: r.push.sent > 0 || r.email.sent, text: `Teste: ${parts.join("; ")}.` });
  }

  async function saveEmail(clear = false) {
    setEmailMsg(null);
    const { error } = await supabase.rpc("set_notify_email_settings", { p_email: email.trim(), p_key: key.trim(), p_clear_key: clear });
    if (error) return setEmailMsg({ ok: false, text: error.message.includes("invalido") ? "Confira o e-mail." : `Erro: ${error.message}` });
    if (clear) setHasKey(false); else if (key.trim()) setHasKey(true);
    setKey("");
    setEmailMsg({ ok: true, text: clear ? "Chave removida. Os avisos por e-mail param." : "E-mail dos avisos salvo." });
  }

  const thisOn = !!here && devices.some((d) => d.endpoint === here);

  return (
    <section className="card p-5 flex flex-col gap-5" aria-labelledby="avisos">
      <div>
        <h2 id="avisos" className="font-semibold text-wine">Avisos de venda</h2>
        <p className="text-xs text-muted">Você recebe um aviso só quando o pagamento é aprovado (Pix ou cartão). Tocando nele, abre o pedido.</p>
      </div>

      <div className="flex flex-col gap-3">
        <b className="text-sm text-wine">No celular</b>
        {support === "ios-browser" && (
          <p className="text-sm rounded-xl bg-[#fff6e5] border border-[#f2d39a] text-[#6b4a12] px-3 py-2">
            No iPhone, o aviso só funciona com o painel instalado: toque em <b>Compartilhar</b> → <b>Adicionar à Tela de Início</b>, abra o painel pelo ícone <b>DUA Painel</b> e volte aqui.
          </p>
        )}
        {support === "no" && <p className="text-sm text-muted">Este navegador não aceita avisos. Use o Chrome no Android ou o painel instalado no iPhone.</p>}
        {devices.length > 0 && (
          <ul className="flex flex-col">
            {devices.map((d) => (
              <li key={d.id} className="flex items-center gap-3 py-2 border-b border-line last:border-0 text-sm">
                <span className="flex-1">{d.label ?? "Aparelho"}{d.endpoint === here && <span className="ml-2 text-xs bg-[#e5f4e4] text-[#1d5b22] rounded-full px-2 py-0.5">este aparelho</span>}
                  <span className="block text-xs text-muted">ativado em {new Date(d.created_at).toLocaleDateString("pt-BR")}</span></span>
                <button type="button" className="text-sm text-red-700 hover:underline" onClick={() => remove(d)} disabled={busy}>Desativar</button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap gap-2">
          {support === "ok" && !thisOn && <button type="button" className="btn-primary h-11" onClick={enable} disabled={busy || perm === "denied"}>{busy ? "Ativando…" : "Ativar neste aparelho"}</button>}
          <button type="button" className="btn-outline h-11" onClick={test} disabled={busy}>Enviar aviso de teste</button>
        </div>
        {perm === "denied" && <p className="text-sm text-red-700">As notificações deste site estão bloqueadas neste aparelho. Libere nos ajustes do navegador ou do celular.</p>}
        {msg && <p role="status" className={`text-sm ${msg.ok ? "text-[#1d5b22]" : "text-red-700"}`}>{msg.text}</p>}
      </div>

      <div className="flex flex-col gap-3 border-t border-line pt-4">
        <b className="text-sm text-wine">Por e-mail</b>
        <div className="grid sm:grid-cols-2 gap-3">
          <label><span className="label">E-mail que recebe os avisos</span>
            <input className="input" type="email" value={email} placeholder="usodua22@gmail.com" onChange={(e) => setEmail(e.target.value)} /></label>
          <label><span className="label">Chave do Resend {hasKey && <span className="text-xs text-[#1d5b22] font-normal">· chave salva</span>}</span>
            <input className="input" type="password" autoComplete="off" value={key} placeholder={hasKey ? "•••••••• (deixe vazio para manter)" : "re_..."} onChange={(e) => setKey(e.target.value)} /></label>
        </div>
        <details className="text-sm text-muted">
          <summary className="cursor-pointer text-rose-dark">Como conseguir a chave (grátis)</summary>
          <ol className="list-decimal pl-5 mt-2 flex flex-col gap-1">
            <li>Crie uma conta em <b>resend.com</b> usando <b>o mesmo e-mail</b> que vai receber os avisos.</li>
            <li>No menu <b>API Keys</b>, toque em <b>Create API Key</b> e copie a chave (começa com <code>re_</code>).</li>
            <li>Cole aqui e salve. Depois use “Enviar aviso de teste”.</li>
          </ol>
          <p className="mt-2">O plano grátis cobre até 3.000 e-mails por mês. Quando o domínio .com.br estiver pronto, dá para enviar com o endereço da loja.</p>
        </details>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn-outline h-11" onClick={() => saveEmail()}>Salvar e-mail</button>
          {hasKey && <button type="button" className="text-sm text-red-700 hover:underline" onClick={() => saveEmail(true)}>Remover chave</button>}
          {emailMsg && <p role="status" className={`text-sm ${emailMsg.ok ? "text-[#1d5b22]" : "text-red-700"}`}>{emailMsg.text}</p>}
        </div>
      </div>
    </section>
  );
}
