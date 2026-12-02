"use client";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useCart } from "./CartProvider";
import { BagIcon, CloseIcon, MenuIcon, SearchIcon } from "./Icons";
import type { Category } from "@/lib/types";

export default function Header({ categories, announcement }: { categories: Category[]; announcement: string }) {
  const { count } = useCart();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const router = useRouter();
  useEffect(() => { document.body.style.overflow = open ? "hidden" : ""; }, [open]);

  function search(e: React.FormEvent) {
    e.preventDefault();
    setOpen(false);
    router.push(`/categoria/todos?q=${encodeURIComponent(q)}`);
  }

  return (
    <>
      <div className="bg-wine text-blush text-[13px] tracking-wide text-center px-4 py-2">{announcement}</div>
      <header className="sticky top-0 z-30 bg-bg/95 backdrop-blur border-b border-line">
        <div className="container-dua grid grid-cols-[1fr_auto_1fr] items-center gap-3 py-2">
          <div className="flex items-center gap-6">
            <button aria-label="Abrir menu" onClick={() => setOpen(true)} className="w-11 h-11 grid place-items-center -ml-2 text-wine lg:hidden"><MenuIcon /></button>
            <nav aria-label="Principal" className="hidden lg:flex gap-7 text-[15px] font-medium text-wine">
              <Link href="/categoria/todos" className="hover:text-rose">Novidades</Link>
              {categories.slice(0, 4).map((c) => <Link key={c.id} href={`/categoria/${c.slug}`} className="hover:text-rose">{c.name}</Link>)}
            </nav>
          </div>
          <Link href="/" aria-label="DUA — página inicial"><Image src="/img/logo-dua.png" alt="DUA" width={86} height={65} priority className="h-12 sm:h-14 w-auto" /></Link>
          <div className="flex items-center justify-end gap-1">
            <form onSubmit={search} role="search" className="hidden md:flex items-center gap-2 bg-blush rounded-full px-4 h-11 w-60">
              <SearchIcon className="w-[18px] h-[18px] text-muted" />
              <label htmlFor="busca" className="sr-only">Buscar</label>
              <input id="busca" value={q} onChange={(e) => setQ(e.target.value)} placeholder="O que você procura?" className="bg-transparent outline-none text-sm w-full" />
            </form>
            <Link href="/sacola" aria-label={`Sacola, ${count} ${count === 1 ? "item" : "itens"}`} className="relative w-11 h-11 grid place-items-center text-wine">
              <BagIcon />
              {count > 0 && <span className="absolute top-1 right-0.5 min-w-[18px] h-[18px] rounded-full bg-rose text-white text-[11px] font-semibold grid place-items-center px-1">{count}</span>}
            </Link>
          </div>
        </div>
      </header>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button aria-label="Fechar menu" className="absolute inset-0 bg-wine/40" onClick={() => setOpen(false)} />
          <div role="dialog" aria-modal="true" aria-label="Menu" className="absolute left-0 top-0 bottom-0 w-[86%] max-w-sm bg-bg p-5 flex flex-col gap-5 overflow-y-auto">
            <div className="flex items-center justify-between">
              <Image src="/img/logo-dua.png" alt="DUA" width={70} height={53} className="h-12 w-auto" />
              <button aria-label="Fechar menu" onClick={() => setOpen(false)} className="w-11 h-11 grid place-items-center text-rose"><CloseIcon /></button>
            </div>
            <form onSubmit={search} role="search" className="flex items-center gap-2 bg-blush rounded-full px-4 h-12">
              <SearchIcon className="w-[18px] h-[18px] text-muted" />
              <label htmlFor="busca-m" className="sr-only">Buscar</label>
              <input id="busca-m" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar produtos" className="bg-transparent outline-none w-full" />
            </form>
            <nav aria-label="Menu" className="flex flex-col text-lg text-wine">
              <Link onClick={() => setOpen(false)} href="/" className="py-3 px-3 rounded-xl hover:bg-blush">Início</Link>
              <Link onClick={() => setOpen(false)} href="/categoria/todos" className="py-3 px-3 rounded-xl hover:bg-blush">Novidades</Link>
              <span className="mt-4 mb-1 px-3 text-xs tracking-[0.25em] text-rose-dark">CATEGORIAS</span>
              {categories.map((c) => (
                <Link key={c.id} onClick={() => setOpen(false)} href={`/categoria/${c.slug}`} className="py-3 px-3 rounded-xl hover:bg-blush flex justify-between">{c.name}<span aria-hidden="true">›</span></Link>
              ))}
              <Link onClick={() => setOpen(false)} href="/sacola" className="mt-4 py-3 px-3 rounded-xl hover:bg-blush">Minha sacola ({count})</Link>
            </nav>
          </div>
        </div>
      )}
    </>
  );
}
