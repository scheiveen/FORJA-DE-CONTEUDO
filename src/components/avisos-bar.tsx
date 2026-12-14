import Link from "next/link";
import { getSpaces } from "@/lib/data";
import { ERICK_ADJUST, STAGE_WAITING } from "@/lib/pieces";
import { createClient } from "@/lib/supabase/server";
import { dayRange } from "@/lib/time";

function Bar({ waiting, adjustments }: { waiting: number | null; adjustments: number | null }) {
  const n = (v: number | null) => (v === null ? "…" : v);
  return (
    <div className="px-3 pt-3" aria-live="polite">
      <div className="flex min-h-11 flex-wrap items-center gap-x-2.5 rounded-[22px] sm:rounded-full border border-stone-800 bg-white/5 px-4 text-[13px] text-stone-400 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-xl">
        <Link href="/" className="inline-flex min-h-11 items-center gap-2">
          <span aria-hidden className="size-2 rounded-full bg-gradient-to-b from-accent-500 to-accent-600" />
          <b className="tabular font-semibold text-stone-100">{n(waiting)}</b>
          <span>
            <span className="hidden sm:inline">aguardando </span>aprovação hoje
          </span>
        </Link>
        <span aria-hidden>·</span>
        <Link href="/ajustes" className="inline-flex min-h-11 items-center gap-2">
          <span aria-hidden className="size-2 rounded-full bg-warn" />
          <b className="tabular font-semibold text-stone-100">{n(adjustments)}</b> ajuste{adjustments === 1 ? "" : "s"} pendente{adjustments === 1 ? "" : "s"}
        </Link>
      </div>
    </div>
  );
}

export function AvisosBarSkeleton() {
  return <Bar waiting={null} adjustments={null} />;
}

/** Topo do app: peças aguardando aprovação com data de hoje e ajustes pedidos não resolvidos. */
export async function AvisosBar() {
  const db = await createClient();
  const spaces = await getSpaces(db);
  const { from, to } = dayRange("hoje", spaces[0]?.timezone ?? "America/Sao_Paulo");
  const [w, a] = await Promise.all([
    db.from("pieces").select("id", { count: "exact", head: true }).eq("stage", STAGE_WAITING).gte("scheduled_at", from.toISOString()).lt("scheduled_at", to.toISOString()),
    // ajustes do revisor o Hermes resolve sozinho: não contam como pendência do Erick
    db.from("pieces").select("id", { count: "exact", head: true }).not("adjustment_requested_at", "is", null).or(ERICK_ADJUST),
  ]);
  return <Bar waiting={w.count ?? 0} adjustments={a.count ?? 0} />;
}
