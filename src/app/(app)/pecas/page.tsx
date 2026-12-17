import Link from "next/link";
import { Suspense } from "react";
import { FiltroSelect } from "@/components/filtro-select";
import { Badge, Codigo, ListSkeleton, Chip, Empty, PageHeader, StageChip, btnHeader, tableCls, tdCls, thCls } from "@/components/ui";
import { urgentLabel } from "@/lib/avisos";
import { FORMAT_LABEL, FORMATS_UI, STAGE_PUBLISHED, STAGE_SCHEDULED, STAGE_WAITING } from "@/lib/pieces";
import { createClient } from "@/lib/supabase/server";
import { ativoId, spacesAtivos } from "@/lib/espaco-ativo";
import { dayLabel, hourLabel } from "@/lib/time";
import type { Format } from "@/lib/zernio";

type SP = Promise<Record<string, string | string[] | undefined>>;

export default function PecasPage({ searchParams }: { searchParams: SP }) {
  return (
    <main>
      <PageHeader title="Peças" subtitle="Tudo que o Hermes produziu, do rascunho ao publicado.">
        <Link href="/pecas/nova" className={btnHeader}>
          Nova peça manual
        </Link>
      </PageHeader>
      <Suspense fallback={<ListSkeleton rows={6} />}>
        <Lista searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

const STATUS_TABS = [
  { value: "", label: "Todas", stages: null },
  { value: "aguardando", label: "Aguardando você", stages: [STAGE_WAITING] },
  { value: "agendadas", label: "Agendadas", stages: [STAGE_SCHEDULED] },
  { value: "publicadas", label: "Publicadas", stages: [STAGE_PUBLISHED] },
];

/** Texto livre da busca, sem os caracteres que mudam o filtro do PostgREST. */
const limpa = (v: string) => v.replace(/[,()%*\\"]/g, " ").trim().slice(0, 80);

async function Lista({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const espaco = str("espaco") || null;
  const formato = FORMATS_UI.some((f) => f.value === str("formato")) ? str("formato") : "";
  const busca = limpa(str("busca"));
  const tab = STATUS_TABS.find((t) => t.value === str("status")) ?? STATUS_TABS[0];
  const db = await createClient();
  const sid = await ativoId();
  const spaces = await spacesAtivos();
  const selected = spaces.find((s) => s.slug === espaco) ?? null;
  let q = db.from("pieces").select("id, codigo, title, space_id, stage, format, mode, platforms, scheduled_at, approved_at, published_at, zernio_post_ids").eq("space_id", sid).order("scheduled_at", { ascending: false, nullsFirst: true }).limit(300);
  if (selected) q = q.eq("space_id", selected.id);
  if (formato) q = q.eq("format", formato);
  if (busca) q = q.or(`title.ilike.*${busca}*,codigo.ilike.*${busca}*`);
  const { data: all, error } = await q;
  if (error) throw new Error(error.message);
  const pieces = tab.stages ? all.filter((p) => tab.stages!.includes(p.stage)) : all;
  const countOf = (stages: string[] | null) => (stages ? all.filter((p) => stages.includes(p.stage)).length : 0);
  const bySpace = new Map(spaces.map((s) => [s.id, s]));
  const now = new Date();
  const href = (patch: Record<string, string>) => {
    const u = new URLSearchParams({ ...(espaco ? { espaco } : {}), ...(formato ? { formato } : {}), ...(busca ? { busca } : {}), ...(tab.value ? { status: tab.value } : {}), ...patch });
    for (const [k, v] of [...u.entries()]) if (!v) u.delete(k);
    return u.size ? `/pecas?${u}` : "/pecas";
  };
  const quando = (p: (typeof pieces)[number]) => {
    const tz = bySpace.get(p.space_id)?.timezone ?? "America/Sao_Paulo";
    return p.scheduled_at ? `${dayLabel(p.scheduled_at, tz)} ${hourLabel(p.scheduled_at, tz)}` : "Sem horário";
  };

  return (
    <div className="space-y-3 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Status" className="snap-row -mx-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:px-0">
          {STATUS_TABS.map((t) => (
            <Chip key={t.value} href={href({ status: t.value })} on={t.value === tab.value} n={countOf(t.stages)}>
              {t.label}
            </Chip>
          ))}
        </nav>
        <FiltroSelect name="formato" label="Formato" value={formato} options={[{ value: "", label: "Todos" }, ...FORMATS_UI]} />
      </div>
      {spaces.length > 1 && (
        <div className="snap-row -mx-4 flex gap-2 overflow-x-auto px-4">
          <Chip href={href({ espaco: "" })} on={!selected}>
            Todos os espaços
          </Chip>
          {spaces.map((s) => (
            <Chip key={s.id} href={href({ espaco: s.slug })} on={selected?.id === s.id}>
              {s.name}
            </Chip>
          ))}
        </div>
      )}
      {busca && (
        <p className="text-sm text-stone-400">
          Busca: <b className="text-stone-100">{busca}</b> · {pieces.length} peça{pieces.length === 1 ? "" : "s"} ·{" "}
          <Link href={href({ busca: "" })} className="text-accent-300 underline underline-offset-2">
            limpar
          </Link>
        </p>
      )}
      {pieces.length === 0 && <Empty>{busca || formato || tab.value ? "Nenhuma peça com esse filtro." : "Nenhuma peça ainda."}</Empty>}

      {/* celular e tablet: lista */}
      {pieces.length > 0 && (
        <ul className="divide-y divide-white/[0.07] glass lg:hidden">
          {pieces.map((p) => {
            const s = bySpace.get(p.space_id);
            return (
              <li key={p.id}>
                <Link href={`/pecas/${p.id}`} className="block px-3 py-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="min-w-0 break-words font-medium">
                      <Codigo c={p.codigo} />
                      {p.title}
                    </span>
                    <span className="tabular shrink-0 text-xs text-stone-400">{quando(p)}</span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {urgentLabel(p, now) && <Badge tone="red">⏰ {urgentLabel(p, now)}</Badge>}
                    {spaces.length > 1 && s && <Badge>{s.name}</Badge>}
                    <Badge tone="sky">{FORMAT_LABEL[p.format as Format] ?? p.format}</Badge>
                    {p.mode === "trial" && <Badge tone="orange">Teste</Badge>}
                    <StageChip stage={p.stage} />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {/* desktop: tabela */}
      {pieces.length > 0 && (
        <div className="glass hidden overflow-hidden lg:block">
          <table className={tableCls}>
            <thead>
              <tr>
                <th scope="col" className={thCls}>
                  Peça
                </th>
                <th scope="col" className={`${thCls} w-32`}>
                  Formato
                </th>
                <th scope="col" className={`${thCls} w-52`}>
                  Status
                </th>
                <th scope="col" className={`${thCls} w-44 text-right`}>
                  Horário
                </th>
              </tr>
            </thead>
            <tbody>
              {pieces.map((p) => (
                <tr key={p.id} className="hover:bg-white/[0.03]">
                  <th scope="row" className={`${tdCls} font-normal`}>
                    <Link href={`/pecas/${p.id}`} className="block min-w-0">
                      <span className="block truncate font-medium text-stone-100">{p.title}</span>
                      <span className="mt-0.5 block text-xs text-stone-400">
                        <span className="font-mono">{p.codigo}</span>
                        {p.mode === "trial" && " · teste"}
                        {spaces.length > 1 && ` · ${bySpace.get(p.space_id)?.name ?? ""}`}
                        {urgentLabel(p, now) && <span className="text-[#FF9A9A]"> · ⏰ {urgentLabel(p, now)}</span>}
                      </span>
                    </Link>
                  </th>
                  <td className={`${tdCls} text-stone-300`}>{FORMAT_LABEL[p.format as Format] ?? p.format}</td>
                  <td className={tdCls}>
                    <StageChip stage={p.stage} />
                  </td>
                  <td className={`${tdCls} tabular text-right text-stone-300`}>{quando(p)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
