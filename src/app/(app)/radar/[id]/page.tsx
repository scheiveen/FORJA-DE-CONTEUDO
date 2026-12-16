import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Markdown } from "@/components/markdown";
import { IdeiaCard } from "@/components/radar-ideia";
import { Badge, btnGhost, btnPrimary, ListSkeleton, PageHeader } from "@/components/ui";
import { RADAR_TIPO_LABEL, type Destaque, type RadarTipo } from "@/lib/radar";
import { createClient } from "@/lib/supabase/server";

export default function RelatorioPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <main>
      <PageHeader title="Radar" />
      <Suspense fallback={<ListSkeleton rows={6} />}>
        <Relatorio params={params} />
      </Suspense>
    </main>
  );
}

const ymd = (d: string) => d.split("-").reverse().join("/");
const n = (v: number | null) => (v == null ? "—" : v.toLocaleString("pt-BR"));
const h2 = "mb-2 text-sm font-semibold uppercase tracking-wide text-stone-400";

async function Relatorio({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = await createClient();
  const [{ data: r }, { data: ideias }] = await Promise.all([
    db.from("radar_reports").select("*, space:spaces(name)").eq("id", id).maybeSingle(),
    db.from("radar_ideas").select("*").eq("report_id", id).order("recomendada", { ascending: false }).order("created_at"),
  ]);
  if (!r) notFound();
  const destaques = (Array.isArray(r.destaques) ? r.destaques : []) as Destaque[];
  const space = r.space as unknown as { name: string } | null;

  return (
    <div className="space-y-6 px-4 py-3">
      <section>
        <span className="flex flex-wrap items-center gap-1.5">
          <Badge tone="sky">{RADAR_TIPO_LABEL[r.tipo as RadarTipo] ?? r.tipo}</Badge>
          {space && <Badge>{space.name}</Badge>}
        </span>
        <h2 className="mt-2 break-words text-xl font-semibold">{r.titulo}</h2>
        <p className="mt-1 text-sm text-stone-400">
          {ymd(r.periodo_inicio)} a {ymd(r.periodo_fim)}
        </p>
        <Link href={`/pedidos/novo?radar=${r.id}`} className={`${btnPrimary} mt-3 w-full sm:w-auto`}>
          Virar pedido o relatório inteiro
        </Link>
      </section>

      {r.resumo_md && (
        <section className="glass p-4">
          <Markdown md={r.resumo_md} />
        </section>
      )}

      {destaques.length > 0 && (
        <section>
          <h2 className={h2}>Destaques</h2>
          {/* celular: cards; desktop: tabela */}
          <ul className="grid grid-cols-1 gap-2 md:grid-cols-2 lg:hidden">
            {destaques.map((d, i) => (
              <li key={i} className="min-w-0 glass p-3 text-sm">
                <p className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold">{d.perfil || "—"}</span>
                  {d.formato && <Badge>{d.formato}</Badge>}
                </p>
                {d.tema && <p className="mt-1 break-words text-stone-200">{d.tema}</p>}
                <p className="mt-1 text-xs text-stone-400">
                  {n(d.curtidas)} curtidas · {n(d.comentarios)} comentários · {n(d.views)} views
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {d.url ? (
                    <a href={d.url} target="_blank" rel="noopener noreferrer" className={btnGhost}>
                      Abrir post
                    </a>
                  ) : (
                    <span />
                  )}
                  <Link href={`/pedidos/novo?radar=${r.id}&destaque=${i}`} className={btnPrimary}>
                    Virar pedido
                  </Link>
                </div>
              </li>
            ))}
          </ul>
          <div className="hidden glass overflow-hidden lg:block">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-stone-400">
                <tr className="border-b border-white/10">
                  <th className="px-3 py-2 font-semibold">Perfil</th>
                  <th className="px-3 py-2 font-semibold">Formato</th>
                  <th className="px-3 py-2 font-semibold">Tema</th>
                  <th className="px-3 py-2 text-right font-semibold">Curtidas</th>
                  <th className="px-3 py-2 text-right font-semibold">Coment.</th>
                  <th className="px-3 py-2 text-right font-semibold">Views</th>
                  <th className="px-3 py-2 font-semibold">
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {destaques.map((d, i) => (
                  <tr key={i} className="border-b border-white/5 last:border-0">
                    <td className="px-3 py-2 font-semibold">{d.perfil || "—"}</td>
                    <td className="px-3 py-2 text-stone-300">{d.formato || "—"}</td>
                    <td className="px-3 py-2 text-stone-200">{d.tema || "—"}</td>
                    <td className="px-3 py-2 text-right font-mono">{n(d.curtidas)}</td>
                    <td className="px-3 py-2 text-right font-mono">{n(d.comentarios)}</td>
                    <td className="px-3 py-2 text-right font-mono">{n(d.views)}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      {d.url && (
                        <a href={d.url} target="_blank" rel="noopener noreferrer" className="mr-3 text-accent-300 underline">
                          Abrir
                        </a>
                      )}
                      <Link href={`/pedidos/novo?radar=${r.id}&destaque=${i}`} className="font-semibold text-accent-300 underline">
                        Virar pedido
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section>
        <h2 className={h2}>
          Ideias <span className="font-mono text-stone-500">{ideias?.length ?? 0}</span>
        </h2>
        {ideias?.length ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {ideias.map((i) => (
              <IdeiaCard key={i.id} i={i} />
            ))}
          </div>
        ) : (
          <p className="text-sm text-stone-400">Sem ideias neste relatório.</p>
        )}
      </section>
    </div>
  );
}
