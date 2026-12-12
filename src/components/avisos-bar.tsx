import Link from "next/link";
import { getSpaces } from "@/lib/data";
import { STAGE_WAITING } from "@/lib/pieces";
import { createClient } from "@/lib/supabase/server";
import { dayRange } from "@/lib/time";

function Bar({ waiting, adjustments }: { waiting: number | null; adjustments: number | null }) {
  const n = (v: number | null) => (v === null ? "…" : v);
  const tone = (v: number | null) => (v ? "border-orange-500/50 bg-orange-500/15 text-orange-200" : "border-stone-800 text-stone-400");
  return (
    <div className="flex flex-wrap gap-2 px-4 pt-2 text-xs" aria-live="polite">
      <Link href="/" className={`max-w-full rounded-lg border px-2.5 py-1.5 ${tone(waiting)}`}>
        <b className="font-mono">{n(waiting)}</b> aguardando aprovação hoje
      </Link>
      <Link href="/ajustes" className={`max-w-full rounded-lg border px-2.5 py-1.5 ${tone(adjustments)}`}>
        <b className="font-mono">{n(adjustments)}</b> ajuste{adjustments === 1 ? "" : "s"} pendente{adjustments === 1 ? "" : "s"}
      </Link>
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
    db.from("pieces").select("id", { count: "exact", head: true }).not("adjustment_requested_at", "is", null),
  ]);
  return <Bar waiting={w.count ?? 0} adjustments={a.count ?? 0} />;
}
