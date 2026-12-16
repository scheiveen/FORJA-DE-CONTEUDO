"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteRequest } from "@/app/(app)/actions";

function Lixeira() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="h-4 w-4 fill-none stroke-current" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
    </svg>
  );
}

/**
 * Excluir pedido com confirmação na própria linha.
 * compact: ícone de lixeira (lista); senão botão largo (detalhe, volta para /pedidos).
 */
export function ExcluirPedido({ id, titulo, compact = false }: { id: string; titulo: string; compact?: boolean }) {
  const [confirmando, setConfirmando] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const excluir = () =>
    start(async () => {
      const r = await deleteRequest(id);
      if (!r.ok) return setMsg(r.message);
      setConfirmando(false);
      if (!compact) router.push("/pedidos");
    });

  if (compact) {
    return confirmando ? (
      <span className="inline-flex items-center gap-1 rounded-full border border-red-500/40 bg-stone-950/95 p-1 text-sm backdrop-blur-xl">
        <button type="button" onClick={excluir} disabled={pending} className="rounded-full bg-red-600 px-3 py-1.5 font-semibold text-white disabled:opacity-60">
          {pending ? "Excluindo…" : "Excluir"}
        </button>
        <button type="button" onClick={() => setConfirmando(false)} className="rounded-full px-3 py-1.5 text-stone-300">
          Não
        </button>
        {msg && (
          <span role="status" className="sr-only">
            {msg}
          </span>
        )}
      </span>
    ) : (
      <button
        type="button"
        onClick={() => setConfirmando(true)}
        aria-label={`Excluir pedido ${titulo}`}
        title="Excluir pedido"
        className="inline-flex h-9 w-9 items-center justify-center rounded-full text-stone-400 hover:bg-white/10 hover:text-[#FF9A9A]"
      >
        <Lixeira />
      </button>
    );
  }

  return (
    <div className="space-y-2">
      {confirmando ? (
        <>
          <p className="text-sm text-stone-300">Excluir este pedido e a conversa com o Hermes? Peças já criadas continuam em Peças.</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setConfirmando(false)} className="inline-flex min-h-12 items-center justify-center rounded-full border border-stone-700 px-5 font-semibold text-stone-100 lg:min-h-11">
              Cancelar
            </button>
            <button type="button" onClick={excluir} disabled={pending} className="inline-flex min-h-12 items-center justify-center rounded-full bg-red-600 px-5 font-semibold text-white disabled:opacity-60 lg:min-h-11">
              {pending ? "Excluindo…" : "Excluir"}
            </button>
          </div>
        </>
      ) : (
        <button type="button" onClick={() => setConfirmando(true)} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-red-500/30 px-5 font-semibold text-[#FF9A9A] hover:bg-red-500/10 lg:min-h-11">
          <Lixeira />
          Excluir pedido
        </button>
      )}
      {msg && (
        <p role="status" className="text-sm text-red-300">
          {msg}
        </p>
      )}
    </div>
  );
}
