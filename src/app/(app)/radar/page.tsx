import Link from "next/link";
import { Suspense } from "react";
import { Badge, Chip, Empty, ListSkeleton, PageHeader } from "@/components/ui";
import { isRadarTipo, RADAR_TIPO_LABEL, RADAR_TIPOS, type RadarTipo } from "@/lib/radar";
import { createClient } from "@/lib/supabase/server";
import { ativoId, spacesAtivos } from "@/lib/espaco-ativo";
import { dayLabel } from "@/lib/time";

export default function RadarPage({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  return (
    <main>
      <PageHeader title="Radar" subtitle="Relatórios do Hermes com ideias de pauta. Qualquer ideia, destaque ou o relatório inteiro vira pedido." />
      <Suspense fallback={<ListSkeleton grid />}>
        <Relatorios searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

const ymd = (d: string) => d.split("-").reverse().slice(0, 2).join("/");

async function Relatorios({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const { tipo: raw } = await searchParams;
  const tipo: RadarTipo | null = isRadarTipo(raw) ? raw : null;
  const db = await createClient();
  const sid = await ativoId();
  let q = db.from("radar_reports").select("id, tipo, titulo, periodo_inicio, periodo_fim, created_at, workspace_id, ideias:radar_ideas(status, recomendada)").eq("workspace_id", sid).order("created_at", { ascending: false }).limit(100);
  if (tipo) q = q.eq("tipo", tipo);
  const [spaces, { data, error }] = await Promise.all([spacesAtivos(), q]);
  if (error) throw new Error(error.message);
  const bySpace = new Map(spaces.map((s) => [s.id, s]));

  return (
    <div className="space-y-4 px-4 py-3">
      <p className="text-sm text-stone-400">O Hermes manda os relatórios em POST /api/hermes/radar. Qualquer ideia (mesmo descartada), destaque ou o relatório inteiro vira pedido.</p>
      <div className="flex gap-2 overflow-x-auto pb-1">
        <Chip href="/radar" on={!tipo}>
          Todos
        </Chip>
        {RADAR_TIPOS.map((t) => (
          <Chip key={t.value} href={`/radar?tipo=${t.value}`} on={tipo === t.value}>
            {t.label}
          </Chip>
        ))}
      </div>
      {data.length === 0 && <Empty>Nenhum relatório {tipo ? `de ${RADAR_TIPO_LABEL[tipo].toLowerCase()} ` : ""}ainda.</Empty>}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {data.map((r) => {
          const space = bySpace.get(r.workspace_id);
          const novas = r.ideias.filter((i) => i.status === "nova").length;
          return (
            <Link key={r.id} href={`/radar/${r.id}`} className="block min-w-0 glass p-3 hover:border-stone-700">
              <span className="flex flex-wrap items-center gap-1.5">
                <Badge tone="sky">{RADAR_TIPO_LABEL[r.tipo as RadarTipo] ?? r.tipo}</Badge>
                {novas > 0 && <Badge tone="orange">{novas} nova{novas > 1 ? "s" : ""}</Badge>}
                {space && spaces.length > 1 && <Badge>{space.name}</Badge>}
              </span>
              <p className="mt-1.5 line-clamp-2 break-words font-semibold" title={r.titulo}>
                {r.titulo}
              </p>
              <p className="mt-1 text-xs text-stone-400">
                {ymd(r.periodo_inicio)} a {ymd(r.periodo_fim)} · {r.ideias.length} ideia{r.ideias.length === 1 ? "" : "s"} · recebido {dayLabel(r.created_at, space?.timezone ?? "America/Sao_Paulo")}
              </p>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
