import Link from "next/link";
import { FORMAT_LABEL } from "@/lib/pieces";
import { FORMAT_ICON, igConflicts, MODE_ICON, stageTone, weekGrid, type WeekPiece } from "@/lib/semana";
import { dayLabel, hourLabel, localNaiveToUtc } from "@/lib/time";
import type { Format } from "@/lib/zernio";
import { Empty } from "./ui";

const dayIso = (day: string, tz: string) => localNaiveToUtc(`${day}T12:00:00`, tz).toISOString();

function Icons({ p }: { p: WeekPiece }) {
  const fmt = FORMAT_LABEL[p.format as Format] ?? p.format;
  return (
    <span className="shrink-0 font-mono" aria-label={`${fmt}, ${p.mode === "trial" ? "teste" : "feed"}`} title={`${fmt} · ${p.mode === "trial" ? "Teste" : "Feed"}`}>
      {FORMAT_ICON[p.format] ?? "•"}
      {MODE_ICON[p.mode] ?? ""}
    </span>
  );
}

function PieceChip({ p, tz, warn, compact }: { p: WeekPiece; tz: string; warn: boolean; compact?: boolean }) {
  return (
    <Link
      href={`/pecas/${p.id}`}
      className={`block min-w-0 rounded-lg border px-2 py-1.5 text-xs leading-tight ${stageTone(p.stage, p.adjustment)} ${warn ? "ring-2 ring-red-500" : ""}`}
      title={`${p.codigo} ${p.title} · ${p.stage} · ${p.spaceName}`}
    >
      <span className="flex items-center gap-1.5">
        <span className="font-mono font-semibold">{hourLabel(p.scheduled_at, tz)}</span>
        <Icons p={p} />
        {warn && <span aria-label="menos de 1h de outro post no mesmo Instagram">⚠</span>}
        {p.urgent && (
          <span className="ml-auto shrink-0 rounded bg-red-600 px-1 text-[10px] font-semibold text-white" title={p.urgent}>
            ⏰<span className="sr-only"> {p.urgent}</span>
          </span>
        )}
      </span>
      <span className={`mt-0.5 ${compact ? "line-clamp-2 break-words" : "block truncate"}`}>
        <span className="font-mono font-semibold">{p.codigo}</span> {p.title}
      </span>
    </Link>
  );
}

export function WeekView({ pieces, days, tz }: { pieces: WeekPiece[]; days: string[]; tz: string }) {
  const { hours, cells, byDay } = weekGrid(pieces, days, tz);
  const { ids: warn, pairs } = igConflicts(pieces);

  return (
    <div className="space-y-3">
      {pairs.length > 0 && (
        <div role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-100">
          <p className="font-semibold">⚠ Posts no mesmo Instagram a menos de 1h</p>
          <ul className="mt-1 space-y-1">
            {pairs.map(([a, b]) => (
              <li key={a.id + b.id} className="break-words">
                {dayLabel(a.scheduled_at, tz)}:{" "}
                <Link href={`/pecas/${a.id}`} className="underline underline-offset-2">
                  {hourLabel(a.scheduled_at, tz)} {a.codigo} {a.title}
                </Link>{" "}
                e{" "}
                <Link href={`/pecas/${b.id}`} className="underline underline-offset-2">
                  {hourLabel(b.scheduled_at, tz)} {b.codigo} {b.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {pieces.length === 0 && <Empty>Nenhuma peça com data nestes 7 dias.</Empty>}

      {/* celular: lista por dia */}
      {pieces.length > 0 && (
        <div className="space-y-4 md:hidden">
          {days.map((d) => (
            <section key={d}>
              <h2 className="mb-1.5 text-sm font-semibold uppercase tracking-wide text-stone-400">{dayLabel(dayIso(d, tz), tz)}</h2>
              {byDay.get(d)!.length === 0 ? (
                <p className="text-sm text-stone-600">Nada previsto.</p>
              ) : (
                <ul className="space-y-1.5">
                  {byDay.get(d)!.map((p) => (
                    <li key={p.id}>
                      <PieceChip p={p} tz={tz} warn={warn.has(p.id)} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      )}

      {/* tablet/desktop: grade 7 dias × horas */}
      {pieces.length > 0 && (
        <div className="hidden md:grid md:grid-cols-[2.5rem_repeat(7,minmax(0,1fr))] md:gap-1">
          <div />
          {days.map((d) => (
            <div key={d} className="truncate pb-1 text-center text-xs font-semibold uppercase tracking-wide text-stone-400">
              {dayLabel(dayIso(d, tz), tz)}
            </div>
          ))}
          {hours.map((h) => (
            <div key={h} className="contents">
              <div className="border-t border-stone-800 pt-1.5 font-mono text-xs text-stone-500">{h}h</div>
              {days.map((d) => (
                <div key={d} className="min-w-0 space-y-1 border-t border-stone-800 py-1">
                  {(cells.get(`${d}|${h}`) ?? []).map((p) => (
                    <PieceChip key={p.id} p={p} tz={tz} warn={warn.has(p.id)} compact />
                  ))}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      <details className="text-xs text-stone-400">
        <summary className="cursor-pointer">Legenda</summary>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {["Pauta", "Roteiro", "Revisão", "Produção", "Aguardando aprovação", "Aprovado", "Agendado", "Publicado"].map((s) => (
            <span key={s} className={`rounded-md border px-1.5 py-0.5 ${stageTone(s, false)}`}>
              {s}
            </span>
          ))}
          <span className={`rounded-md border px-1.5 py-0.5 ${stageTone("", true)}`}>Ajuste pedido</span>
        </div>
        <p className="mt-2">
          {Object.entries(FORMAT_ICON)
            .map(([f, i]) => `${i} ${FORMAT_LABEL[f as Format]}`)
            .join(" · ")}{" "}
          · {MODE_ICON.feed} Feed · {MODE_ICON.trial} Teste · ⚠ menos de 1h de outro post no mesmo Instagram · ⏰ sem aprovação e sai em menos de 2h
        </p>
      </details>
    </div>
  );
}
