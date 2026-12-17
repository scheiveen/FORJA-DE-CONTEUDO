import Link from "next/link";
import { ERICK_ADJUST, STAGE_WAITING } from "@/lib/pieces";
import { createClient } from "@/lib/supabase/server";
import { ativoId } from "@/lib/espaco-ativo";

function Counters({ waiting, adjustments }: { waiting: number | null; adjustments: number | null }) {
  const n = (v: number | null) => (v === null ? "…" : v);
  return (
    <>
      <Link href="/" className="inline-flex min-h-11 items-center gap-2 whitespace-nowrap">
        <span aria-hidden className="size-2 rounded-full bg-accent-500" />
        <b className="tabular font-semibold text-stone-100">{n(waiting)}</b> para aprovar
      </Link>
      <Link href="/ajustes" className="inline-flex min-h-11 items-center gap-2 whitespace-nowrap">
        <span aria-hidden className="size-2 rounded-full bg-warn" />
        <b className="tabular font-semibold text-stone-100">{n(adjustments)}</b> ajuste{adjustments === 1 ? "" : "s"} pendente{adjustments === 1 ? "" : "s"}
      </Link>
    </>
  );
}

const glassBar = "border border-white/[0.09] bg-white/5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-[24px] backdrop-saturate-[160%]";

function Bar({ waiting, adjustments }: { waiting: number | null; adjustments: number | null }) {
  return (
    <div aria-live="polite">
      {/* celular e tablet: só os contadores */}
      <div className="px-3 pt-3 lg:hidden">
        <div className={`flex min-h-11 flex-wrap items-center gap-x-4 rounded-[22px] px-4 text-[13px] text-stone-400 sm:rounded-full ${glassBar}`}>
          <Counters waiting={waiting} adjustments={adjustments} />
        </div>
      </div>
      {/* desktop: contadores, busca e Novo pedido */}
      <div className="hidden px-3 pt-3 lg:block">
        <div className={`flex min-h-14 items-center gap-4 rounded-full py-1.5 pl-[18px] pr-1.5 text-[13px] text-stone-400 ${glassBar}`}>
          <div className="flex items-center gap-3.5">
            <Counters waiting={waiting} adjustments={adjustments} />
          </div>
          <form action="/pecas" role="search" className="ml-auto flex h-10 max-w-[420px] flex-1 items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 text-stone-400">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden>
              <circle cx="11" cy="11" r="6.5" />
              <path d="M20 20l-4-4" />
            </svg>
            <input type="search" name="busca" aria-label="Buscar peça por título ou código" placeholder="Buscar peça por título ou código" className="min-w-0 flex-1 bg-transparent !text-sm text-stone-100 placeholder:text-stone-400 focus:outline-none" />
          </form>
          <Link
            href="/pedidos/novo"
            className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-gradient-to-b from-accent-500 to-accent-600 px-[18px] text-sm font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_8px_24px_rgba(46,107,255,0.30)]"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
              <path d="M12 5v14M5 12h14" />
            </svg>
            Novo pedido
          </Link>
        </div>
      </div>
    </div>
  );
}

export function AvisosBarSkeleton() {
  return <Bar waiting={null} adjustments={null} />;
}

/** Topo do app: peças aguardando aprovação e ajustes pedidos não resolvidos. No desktop, também busca e Novo pedido. */
export async function AvisosBar() {
  const db = await createClient();
  const sid = await ativoId();
  const [w, a] = await Promise.all([
    db.from("pieces").select("id", { count: "exact", head: true }).eq("space_id", sid).eq("stage", STAGE_WAITING),
    // ajustes do revisor o Hermes resolve sozinho: não contam como pendência do Erick
    db.from("pieces").select("id", { count: "exact", head: true }).eq("space_id", sid).not("adjustment_requested_at", "is", null).or(ERICK_ADJUST),
  ]);
  return <Bar waiting={w.count ?? 0} adjustments={a.count ?? 0} />;
}
