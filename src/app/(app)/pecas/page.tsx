import Link from "next/link";
import { Suspense } from "react";
import { Badge, CardSkeleton, Chip, Empty, PageHeader } from "@/components/ui";
import { urgentLabel } from "@/lib/avisos";
import { getSpaces } from "@/lib/data";
import { FORMAT_LABEL } from "@/lib/pieces";
import { createClient } from "@/lib/supabase/server";
import { dayLabel, hourLabel } from "@/lib/time";
import type { Format } from "@/lib/zernio";

type SP = Promise<Record<string, string | string[] | undefined>>;

export default function PecasPage({ searchParams }: { searchParams: SP }) {
  return (
    <main>
      <PageHeader title="Peças">
        <Link href="/pecas/nova" className="shrink-0 rounded-lg bg-orange-500 px-3 py-1.5 text-sm font-semibold text-stone-950">
          Nova
        </Link>
      </PageHeader>
      <Suspense fallback={<CardSkeleton count={1} />}>
        <Lista searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Lista({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const espaco = typeof sp.espaco === "string" ? sp.espaco : null;
  const db = await createClient();
  const spaces = await getSpaces(db);
  const selected = spaces.find((s) => s.slug === espaco) ?? null;
  let q = db.from("pieces").select("id, title, space_id, stage, format, mode, platforms, scheduled_at, approved_at, published_at, zernio_post_ids").order("scheduled_at", { ascending: false, nullsFirst: true }).limit(200);
  if (selected) q = q.eq("space_id", selected.id);
  const { data: pieces, error } = await q;
  if (error) throw new Error(error.message);
  const bySpace = new Map(spaces.map((s) => [s.id, s]));
  const now = new Date();

  return (
    <div className="space-y-3 px-4 py-3">
      <div className="snap-row -mx-4 flex gap-2 overflow-x-auto px-4">
        <Chip href="/pecas" on={!selected}>
          Todos
        </Chip>
        {spaces.map((s) => (
          <Chip key={s.id} href={`/pecas?espaco=${s.slug}`} on={selected?.id === s.id}>
            {s.name}
          </Chip>
        ))}
      </div>
      {pieces.length === 0 && <Empty>Nenhuma peça ainda.</Empty>}
      <ul className="divide-y divide-stone-800 rounded-2xl border border-stone-800 bg-stone-900">
        {pieces.map((p) => {
          const s = bySpace.get(p.space_id);
          const tz = s?.timezone ?? "America/Sao_Paulo";
          return (
            <li key={p.id}>
              <Link href={`/pecas/${p.id}`} className="block px-3 py-3">
                <div className="flex items-start justify-between gap-2">
                  <span className="min-w-0 break-words font-medium">{p.title}</span>
                  <span className="shrink-0 font-mono text-xs text-stone-400">{p.scheduled_at ? `${dayLabel(p.scheduled_at, tz)} ${hourLabel(p.scheduled_at, tz)}` : "sem data"}</span>
                </div>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {urgentLabel(p, now) && <span className="rounded-md bg-red-600 px-1.5 py-0.5 text-[11px] font-semibold text-white">⏰ {urgentLabel(p, now)}</span>}
                  {s && <Badge>{s.name}</Badge>}
                  <Badge tone="sky">{FORMAT_LABEL[p.format as Format] ?? p.format}</Badge>
                  {p.mode === "trial" && <Badge tone="orange">Teste</Badge>}
                  <Badge>{p.stage}</Badge>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
