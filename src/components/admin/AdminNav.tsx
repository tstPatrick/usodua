"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [
  { href: "/admin", label: "Início" },
  { href: "/admin/produtos", label: "Produtos" },
  { href: "/admin/cores", label: "Cores" },
  { href: "/admin/estoque", label: "Estoque" },
  { href: "/admin/pedidos", label: "Pedidos" },
  { href: "/admin/categorias", label: "Categorias" },
  { href: "/admin/cupons", label: "Cupons" },
  { href: "/admin/avaliacoes", label: "Avaliações" },
  { href: "/admin/configuracoes", label: "Configurações" },
];

export default function AdminNav() {
  const path = usePathname();
  return (
    <nav aria-label="Painel" className="flex md:flex-col gap-1 relative overflow-x-auto">
      {items.map((i) => {
        const active = i.href === "/admin" ? path === "/admin" : path.startsWith(i.href);
        return (
          <Link
            key={i.href}
            href={i.href}
            aria-current={active ? "page" : undefined}
            className={`whitespace-nowrap rounded-xl px-4 py-2.5 text-[15px] font-medium ${active ? "bg-blush text-rose-dark" : "text-wine hover:bg-blush/60"}`}
          >
            {i.label}
          </Link>
        );
      })}
    </nav>
  );
}
