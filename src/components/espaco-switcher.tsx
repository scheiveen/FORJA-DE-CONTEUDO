"use client";

import Link from "next/link";
import { useRef } from "react";
import { trocarEspaco } from "@/app/(app)/espaco-acao";
import { EspacoAvatar } from "./logo-espaco";

export type EspacoLite = { id: string; name: string; logo: string | null };

/** Seletor único do espaço ativo (abaixo da logo). Tudo no app mostra e cria só no espaço escolhido. */
export function EspacoSwitcher({ espacos, ativo, className = "" }: { espacos: EspacoLite[]; ativo: EspacoLite | null; className?: string }) {
  const ref = useRef<HTMLDetailsElement>(null);
  return (
    <details ref={ref} className={`group relative ${className}`}>
      <summary
        aria-label={`Espaço ativo: ${ativo?.name ?? "nenhum"}. Trocar espaço`}
        className="flex h-11 cursor-pointer list-none items-center gap-2.5 rounded-full border border-white/12 bg-white/[0.06] pl-1.5 pr-3 text-sm font-semibold [&::-webkit-details-marker]:hidden"
      >
        <EspacoAvatar name={ativo?.name ?? "…"} logo={ativo?.logo ?? null} size={32} />
        <span className="min-w-0 flex-1 truncate">{ativo?.name ?? "Criar espaço"}</span>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#A1A1AA" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M8 9l4-4 4 4M8 15l4 4 4-4" />
        </svg>
      </summary>
      <div className="absolute inset-x-0 top-12 z-40 rounded-2xl border border-white/10 bg-[#141418] p-1.5 shadow-2xl">
        <ul className="max-h-72 overflow-y-auto">
          {espacos.map((s) => (
            <li key={s.id}>
              <form action={trocarEspaco.bind(null, s.id)}>
                <button
                  className={`flex min-h-11 w-full items-center gap-2.5 rounded-xl px-2 text-left text-sm ${s.id === ativo?.id ? "bg-white/10 font-semibold" : "hover:bg-white/5"}`}
                  aria-current={s.id === ativo?.id ? "true" : undefined}
                >
                  <EspacoAvatar name={s.name} logo={s.logo} size={28} />
                  <span className="min-w-0 flex-1 truncate">{s.name}</span>
                  {s.id === ativo?.id && <span className="text-accent-300">✓</span>}
                </button>
              </form>
            </li>
          ))}
        </ul>
        <div className="mt-1 border-t border-white/10 pt-1">
          <Link href="/espacos" onClick={() => ref.current?.removeAttribute("open")} className="flex min-h-11 items-center rounded-xl px-2 text-sm text-stone-300 hover:bg-white/5">
            Gerenciar espaços e + novo cliente
          </Link>
        </div>
      </div>
    </details>
  );
}
