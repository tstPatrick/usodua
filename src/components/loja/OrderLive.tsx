"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useCart } from "./CartProvider";

/** Limpa a sacola após a compra e atualiza a página enquanto o Pix não é pago. */
export function OrderLive({ waiting, isNew }: { waiting: boolean; isNew: boolean }) {
  const router = useRouter();
  const { clear, ready } = useCart();
  useEffect(() => { if (isNew && ready) clear(); }, [isNew, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => router.refresh(), 8000);
    return () => clearInterval(t);
  }, [waiting, router]);
  return null;
}

export function CopyPix({ code }: { code: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button type="button" className="btn-primary w-full h-14 text-lg"
      onClick={async () => { await navigator.clipboard.writeText(code); setOk(true); setTimeout(() => setOk(false), 2500); }}>
      {ok ? "Código copiado!" : "Copiar código Pix"}
    </button>
  );
}
