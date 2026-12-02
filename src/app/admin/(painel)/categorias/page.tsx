"use client";
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { slugify } from "@/lib/format";
import type { Category } from "@/lib/types";

export default function CategoriasPage() {
  const supabase = createClient();
  const [cats, setCats] = useState<Category[]>([]);
  const [name, setName] = useState("");
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    const { data } = await createClient().from("categories").select("*").order("position");
    setCats(data ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const { error } = await supabase.from("categories").insert({ name: name.trim(), slug: slugify(name), position: cats.length + 1 });
    setMsg(error ? (error.code === "23505" ? "Já existe uma categoria com esse nome." : error.message) : "Categoria criada.");
    setName("");
    load();
  }
  async function update(c: Category, patch: Partial<Category>) {
    await supabase.from("categories").update(patch).eq("id", c.id);
    load();
  }
  async function move(i: number, dir: -1 | 1) {
    const a = cats[i], b = cats[i + dir];
    if (!b) return;
    await Promise.all([
      supabase.from("categories").update({ position: b.position }).eq("id", a.id),
      supabase.from("categories").update({ position: a.position }).eq("id", b.id),
    ]);
    load();
  }
  async function remove(c: Category) {
    if (!confirm(`Excluir a categoria "${c.name}"? Os produtos dela ficam sem categoria.`)) return;
    await supabase.from("categories").delete().eq("id", c.id);
    load();
  }

  return (
    <div className="flex flex-col gap-6 max-w-3xl">
      <h1 className="h-serif text-4xl">Categorias</h1>
      <form onSubmit={add} className="flex gap-2">
        <label htmlFor="cat" className="sr-only">Nova categoria</label>
        <input id="cat" className="input" placeholder="Nova categoria (ex.: Vestidos)" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn-primary h-11">Adicionar</button>
      </form>
      {msg && <p role="status" className="text-sm text-muted">{msg}</p>}
      <ul className="card divide-y divide-line">
        {cats.map((c, i) => (
          <li key={c.id} className="flex flex-wrap items-center gap-2 p-3">
            <div className="flex flex-col">
              <button aria-label="Subir" onClick={() => move(i, -1)} disabled={i === 0} className="w-8 h-6 disabled:opacity-30">▲</button>
              <button aria-label="Descer" onClick={() => move(i, 1)} disabled={i === cats.length - 1} className="w-8 h-6 disabled:opacity-30">▼</button>
            </div>
            <input aria-label="Nome" className="input flex-1 min-w-40" defaultValue={c.name} onBlur={(e) => e.target.value !== c.name && update(c, { name: e.target.value })} />
            <label className="flex items-center gap-2 text-sm px-2">
              <input type="checkbox" className="w-5 h-5 accent-[#b04f6b]" checked={c.active} onChange={(e) => update(c, { active: e.target.checked })} /> No site
            </label>
            <button onClick={() => remove(c)} className="text-sm text-red-700 px-3 py-2 hover:underline">Excluir</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
