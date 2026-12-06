"use client";
import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import ColorPicker from "./ColorPicker";

type Color = { id: string; name: string; hex: string; position: number };
type Msg = { ok: boolean; text: string } | null;

const key = (s: string) => s.trim().toLowerCase();

/** Página Cores: cadastrar, renomear, ajustar o tom, mudar a ordem e apagar. */
export default function ColorsManager({ initial, uses }: { initial: Color[]; uses: Record<string, number> }) {
  const supabase = useMemo(() => createClient(), []);
  const [list, setList] = useState<Color[]>(initial);
  const [name, setName] = useState("");
  const [hex, setHex] = useState("#e8b4b8");
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [edit, setEdit] = useState({ name: "", hex: "" });

  const taken = (n: string, except?: string) => list.some((c) => c.id !== except && key(c.name) === key(n));

  async function add() {
    const n = name.trim();
    if (!n) return setMsg({ ok: false, text: "Digite o nome da cor." });
    if (taken(n)) return setMsg({ ok: false, text: `"${n}" já está cadastrada.` });
    setBusy(true);
    const position = list.reduce((m, c) => Math.max(m, c.position), -1) + 1;
    const { data, error } = await supabase.from("colors").insert({ name: n, hex, position }).select("id, name, hex, position").single();
    setBusy(false);
    if (error) return setMsg({ ok: false, text: `Não foi possível cadastrar: ${error.message}` });
    setList((l) => [...l, data as Color]);
    setName("");
    setMsg({ ok: true, text: `"${n}" cadastrada. Os próximos produtos já começam com ela.` });
  }

  async function saveEdit(c: Color) {
    const n = edit.name.trim();
    if (!n) return setMsg({ ok: false, text: "O nome não pode ficar vazio." });
    if (taken(n, c.id)) return setMsg({ ok: false, text: `"${n}" já está cadastrada.` });
    setBusy(true);
    const { error } = await supabase.from("colors").update({ name: n, hex: edit.hex }).eq("id", c.id);
    setBusy(false);
    if (error) return setMsg({ ok: false, text: `Não foi possível salvar: ${error.message}` });
    setList((l) => l.map((x) => (x.id === c.id ? { ...x, name: n, hex: edit.hex } : x)));
    setEditId(null);
    setMsg({ ok: true, text: `"${n}" salva. Os produtos que já têm essa cor não mudam.` });
  }

  async function del(c: Color) {
    if (!confirm(`Apagar "${c.name}" da lista de cores? Os produtos que já têm essa cor continuam com ela.`)) return;
    setBusy(true);
    const { error } = await supabase.from("colors").delete().eq("id", c.id);
    setBusy(false);
    if (error) return setMsg({ ok: false, text: `Não foi possível apagar: ${error.message}` });
    setList((l) => l.filter((x) => x.id !== c.id));
    setMsg({ ok: true, text: `"${c.name}" apagada da lista.` });
  }

  async function move(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    const next = [...list];
    [next[i], next[j]] = [next[j], next[i]];
    const withPos = next.map((c, p) => ({ ...c, position: p }));
    setList(withPos);
    const changed = withPos.filter((c) => c.position !== list.find((x) => x.id === c.id)?.position);
    for (const c of changed) await supabase.from("colors").update({ position: c.position }).eq("id", c.id);
  }

  return (
    <>
      <section className="card p-5 flex flex-col gap-3" aria-labelledby="nova-cor">
        <h2 id="nova-cor" className="font-semibold text-wine">Nova cor</h2>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex-1 min-w-[180px]">
            <span className="label">Nome</span>
            <input className="input" value={name} placeholder="Ex.: Rosa chá" onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} />
          </label>
          <div>
            <span className="label">Tom</span>
            <ColorPicker hex={hex} name={name} photos={[]} label="Escolher o tom da nova cor" onPick={(v) => { setHex(v.hex); if (!name.trim() && v.name) setName(v.name); }} />
          </div>
          <button type="button" className="btn-primary h-11" onClick={add} disabled={busy}>+ Cadastrar cor</button>
        </div>
        <p className="text-xs text-muted">Use o nome que a cliente vai ver na loja.</p>
      </section>

      {msg && <p role="status" className={`rounded-xl px-4 py-2.5 text-sm ${msg.ok ? "bg-[#e5f4e4] text-[#1d5b22]" : "bg-[#fde2e1] text-[#b3261e]"}`}>{msg.text}</p>}

      <section className="card" aria-label={`${list.length} cores cadastradas`}>
        <div className="px-5 py-3 border-b border-line text-sm text-muted">
          {list.length} {list.length === 1 ? "cor cadastrada" : "cores cadastradas"}. Esta ordem é a ordem em que aparecem no cadastro do produto.
        </div>
        {list.length === 0 && <p className="p-5 text-muted">Nenhuma cor ainda. Cadastre a primeira acima.</p>}
        <ul>
          {list.map((c, i) => {
            const n = uses[key(c.name)] ?? 0;
            const editing = editId === c.id;
            return (
              <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 sm:px-5 py-3 border-b border-line last:border-0">
                <div className="flex flex-col">
                  <button type="button" aria-label={`Subir ${c.name}`} disabled={i === 0 || busy} onClick={() => move(i, -1)} className="w-7 h-5 text-xs text-wine disabled:opacity-25">▲</button>
                  <button type="button" aria-label={`Descer ${c.name}`} disabled={i === list.length - 1 || busy} onClick={() => move(i, 1)} className="w-7 h-5 text-xs text-wine disabled:opacity-25">▼</button>
                </div>
                {editing ? (
                  <>
                    <ColorPicker hex={edit.hex} name={edit.name} photos={[]} label={`Ajustar o tom de ${c.name}`} onPick={(v) => setEdit((e) => ({ ...e, hex: v.hex }))} />
                    <label className="flex-1 min-w-[140px]">
                      <span className="sr-only">Nome da cor</span>
                      <input className="input h-10" value={edit.name} autoFocus onChange={(e) => setEdit((x) => ({ ...x, name: e.target.value }))}
                        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); saveEdit(c); } if (e.key === "Escape") setEditId(null); }} />
                    </label>
                    <button type="button" className="btn-primary h-10 px-4" onClick={() => saveEdit(c)} disabled={busy}>Salvar</button>
                    <button type="button" className="text-sm text-wine hover:underline" onClick={() => setEditId(null)}>Cancelar</button>
                  </>
                ) : (
                  <>
                    <span className="w-10 h-10 rounded-xl ring-1 ring-inset ring-black/10 shrink-0" style={{ background: c.hex }} aria-hidden />
                    <span className="flex-1 min-w-0">
                      <b className="block font-medium text-wine">{c.name}</b>
                      <span className="text-sm text-muted">{n ? `em ${n} produto${n === 1 ? "" : "s"}` : "ainda sem produto"}</span>
                    </span>
                    <span className="flex flex-col sm:flex-row items-end sm:items-center gap-1 sm:gap-4">
                      <button type="button" className="text-sm text-rose-dark hover:underline" onClick={() => { setEditId(c.id); setEdit({ name: c.name, hex: c.hex }); setMsg(null); }}>Editar</button>
                      <button type="button" className="text-sm text-red-700 hover:underline" onClick={() => del(c)} disabled={busy}>Apagar</button>
                    </span>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
