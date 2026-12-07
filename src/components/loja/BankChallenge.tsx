"use client";
import { useEffect, useRef } from "react";

/** Confirmação pedida pelo banco (3DS): a tela do banco abre aqui mesmo, por cima do checkout. */
export default function BankChallenge({ url, creq, next }: { url: string; creq: string; next: string }) {
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    form.current?.submit();
    const done = (e: MessageEvent) => {
      if ((e.data as { status?: string } | null)?.status === "COMPLETE") window.location.href = next;
    };
    window.addEventListener("message", done);
    return () => window.removeEventListener("message", done);
  }, [next]);

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="bank-t" className="fixed inset-0 z-[200] bg-black/50 grid place-items-center p-3">
      <div className="bg-white rounded-2xl w-full max-w-[520px] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-line">
          <h2 id="bank-t" className="font-semibold text-wine text-lg">Confirme a compra com o seu banco</h2>
          <p className="text-sm text-muted">Seu banco pediu uma confirmação de segurança. Siga as instruções abaixo; depois você volta para o pedido.</p>
        </div>
        <iframe name="dua-bank" title="Confirmação do banco" className="w-full h-[440px] bg-white" />
        <form ref={form} method="POST" action={url} target="dua-bank" className="hidden"><input type="hidden" name="creq" value={creq} /></form>
        <div className="px-5 py-3 border-t border-line flex justify-end">
          <a href={next} className="text-sm text-rose-dark underline">Já confirmei, ver meu pedido</a>
        </div>
      </div>
    </div>
  );
}
