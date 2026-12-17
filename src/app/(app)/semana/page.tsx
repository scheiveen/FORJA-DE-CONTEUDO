import Link from "next/link";
import { Suspense } from "react";
import { WeekView } from "@/components/week-view";
import { Chip, PageHeader } from "@/components/ui";
import { urgentLabel } from "@/lib/avisos";
import { weekRange, weekStart, type WeekPiece } from "@/lib/semana";
import { createClient } from "@/lib/supabase/server";
import { ativoId, spacesAtivos } from "@/lib/espaco-ativo";
import { addDays } from "@/lib/time";

type SP = Promise<Record<string, string | string[] | undefined>>;

export default function SemanaPage({ searchParams }: { searchParams: SP }) {
  return (
    <main>
      <PageHeader title="Semana" subtitle="7 dias de todos os espaços, por horário." />
      <Suspense fallback={<WeekSkeleton />}>
        <Semana searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

function WeekSkeleton() {
  return (
    <div className="space-y-4 px-4 py-3" aria-busy>
      <div className="h-8 w-2/3 animate-pulse rounded-lg bg-stone-900" />
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} className="space-y-1.5 md:hidden">
          <div className="h-4 w-24 animate-pulse rounded bg-stone-900" />
          <div className="h-11 animate-pulse rounded-lg bg-stone-900" />
        </div>
      ))}
      <div className="hidden gap-1 md:grid md:grid-cols-[2.5rem_repeat(7,minmax(0,1fr))]">
        {Array.from({ length: 32 }, (_, i) => (
          <div key={i} className={`animate-pulse rounded-lg bg-stone-900 ${i % 8 === 0 ? "invisible" : i < 8 ? "h-4" : "h-16"}`} />
        ))}
      </div>
    </div>
  );
}

async function Semana({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const db = await createClient();
  const sid = await ativoId();
  const spaces = await spacesAtivos();
  const tz = spaces[0]?.timezone ?? "America/Sao_Paulo";
  const now = new Date();
  const start = weekStart(sp.de, tz, now);
  const { days, from, to } = weekRange(start, tz);

  const { data, error } = await db
    .from("pieces")
    .select("id, codigo, title, stage, format, mode, platforms, scheduled_at, space_id, adjustment_requested_at, adjustment_source, approved_at, published_at, zernio_post_ids").eq("space_id", sid)
    .gte("scheduled_at", from.toISOString())
    .lt("scheduled_at", to.toISOString())
    .order("scheduled_at");
  if (error) throw new Error(error.message);
  const bySpace = new Map(spaces.map((s) => [s.id, s]));
  const pieces: WeekPiece[] = data.flatMap((p) => {
    const s = bySpace.get(p.space_id);
    if (!s || !p.scheduled_at) return [];
    return [{ id: p.id, codigo: p.codigo, title: p.title, stage: p.stage, format: p.format, mode: p.mode, platforms: p.platforms, scheduled_at: p.scheduled_at, spaceName: s.name, igAccount: s.zernio_instagram_account_id, adjustment: !!p.adjustment_requested_at && p.adjustment_source !== "revisor", urgent: urgentLabel(p, now) }];
  });
  const fmt = (d: string) => d.slice(8, 10) + "/" + d.slice(5, 7);

  return (
    <div className="space-y-3 px-4 py-3">
      <div className="flex items-center gap-2">
        <Chip href={`/semana?de=${addDays(start, -7)}`} on={false}>
          ← 7 dias
        </Chip>
        <span className="min-w-0 flex-1 truncate text-center text-sm text-stone-300">
          {fmt(days[0])} – {fmt(days[6])}
        </span>
        <Chip href={`/semana?de=${addDays(start, 7)}`} on={false}>
          7 dias →
        </Chip>
      </div>
      <p className="text-sm text-stone-400">
        {pieces.length} peça{pieces.length === 1 ? "" : "s"} de todos os espaços · <Link href="/semana" className="underline underline-offset-2">hoje</Link>
      </p>
      <WeekView pieces={pieces} days={days} tz={tz} />
    </div>
  );
}
