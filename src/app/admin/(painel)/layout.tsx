import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import AdminNav from "@/components/admin/AdminNav";
import LogoutButton from "@/components/admin/LogoutButton";

export const dynamic = "force-dynamic";

export default async function PainelLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/admin/login");
  const { data: admin } = await supabase.from("admins").select("user_id").eq("user_id", user.id).maybeSingle();

  if (!admin) {
    return (
      <main className="min-h-screen grid place-items-center p-6 text-center">
        <div className="card p-8 max-w-md">
          <h1 className="h-serif text-3xl mb-2">Sem acesso ao painel</h1>
          <p className="text-muted mb-6">Esta conta ({user.email}) não é administradora da loja.</p>
          <LogoutButton className="btn-outline" />
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-[#fdf6f7] md:flex">
      <aside className="md:w-60 md:min-h-screen bg-white border-b md:border-b-0 md:border-r border-line p-4 flex md:flex-col gap-4 md:sticky md:top-0 md:h-screen">
        <Link href="/admin" className="hidden md:block px-2 pt-2 pb-4">
          <Image src="/img/logo-dua.png" alt="DUA — painel" width={80} height={60} className="h-14 w-auto" />
        </Link>
        <div className="flex-1 min-w-0"><AdminNav /></div>
        <div className="hidden md:flex flex-col gap-1 text-sm">
          <Link href="/" target="_blank" className="px-4 py-2 text-rose-dark hover:underline">Ver a loja ↗</Link>
          <span className="px-4 text-xs text-muted truncate" title={user.email}>{user.email}</span>
          <LogoutButton className="text-left px-4 py-2 text-wine hover:underline" />
        </div>
      </aside>
      <main className="flex-1 min-w-0 p-4 sm:p-8">{children}</main>
    </div>
  );
}
