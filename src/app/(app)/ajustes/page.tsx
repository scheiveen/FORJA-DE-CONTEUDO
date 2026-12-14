import Link from "next/link";
import { Suspense } from "react";
import { Badge, Codigo, ListSkeleton, Empty, PageHeader } from "@/components/ui";
import { getSpaces } from "@/lib/data";
import { ERICK_ADJUST } from "@/lib/pieces";
import { createClient } from "@/lib/supabase/server";
import { dayLabel, hourLabel } from "@/lib/time";
import { resolveAdjustment } from "../actions";

export default function AjustesPage() {
  return (
    <main>
      <PageHeader title="Ajustes pedidos" />
      <Suspense fallback={<ListSkeleton grid />}>
        <Ajustes />
      </Suspense>
    </main>
  );
}

async function Ajustes() {
  const db = await createClient();
  const [spaces, { data: pieces, error }] = await Promise.all([
    getSpaces(db),
    db
      .from("pieces")
      .select("id, codigo, title, space_id, stage, adjustment_note, adjustment_requested_at, scheduled_at")
      .not("adjustment_requested_at", "is", null)
      .or(ERICK_ADJUST)
      .order("adjustment_requested_at", { ascending: false }),
  ]);
  if (error) throw new Error(error.message);
  const bySpace = new Map(spaces.map((s) => [s.id, s]));

  return (
    <div className="space-y-3 px-4 py-3">
      <p className="text-sm text-stone-400">Ajustes que você pediu. O Hermes lê em GET /api/hermes/ajustes e devolve a peça corrigida; os do revisor aparecem na própria peça.</p>
      {pieces.length === 0 && <Empty>Nenhum ajuste pendente.</Empty>}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {pieces.map((p) => {
          const s = bySpace.get(p.space_id);
          const tz = s?.timezone ?? "America/Sao_Paulo";
          return (
            <article key={p.id} className="glass p-3">
              <div className="mb-1 flex flex-wrap items-center gap-1.5">
                {s && <Badge>{s.name}</Badge>}
                <Badge tone="red">{p.stage}</Badge>
                {p.scheduled_at && (
                  <span className="text-xs text-stone-400">
                    previsto {dayLabel(p.scheduled_at, tz)} {hourLabel(p.scheduled_at, tz)}
                  </span>
                )}
              </div>
              <Link href={`/pecas/${p.id}`} className="block break-words font-semibold">
                <Codigo c={p.codigo} />
                {p.title}
              </Link>
              <p className="mt-2 whitespace-pre-wrap break-words rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-100">{p.adjustment_note}</p>
              <p className="mt-1 text-xs text-stone-500">
                pedido em {dayLabel(p.adjustment_requested_at!, tz)} {hourLabel(p.adjustment_requested_at!, tz)}
              </p>
              <form action={resolveAdjustment.bind(null, p.id)} className="mt-2">
                <button className="text-sm text-stone-300 underline underline-offset-4">Marcar como resolvido</button>
              </form>
            </article>
          );
        })}
      </div>
    </div>
  );
}
