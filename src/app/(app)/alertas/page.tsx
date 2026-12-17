import Link from "next/link";
import { Suspense } from "react";
import { alertHref, TIPO_ALERTA, type AlertRow } from "@/components/alertas";
import { NotificacoesBotao } from "@/components/tempo-real";
import { Badge, ListSkeleton, PageHeader, SectionTitle } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { ativoId } from "@/lib/espaco-ativo";
import { dayLabel, hourLabel } from "@/lib/time";

export default function AlertasPage() {
  return (
    <main>
      <PageHeader title="Alertas" subtitle="Conta caída, post que falhou ou peça atrasada. Você é avisado na hora." />
      <Suspense fallback={<ListSkeleton />}>
        <Alertas />
      </Suspense>
    </main>
  );
}

const TZ = "America/Sao_Paulo";

async function Alertas() {
  const db = await createClient();
  const sid = await ativoId();
  const { data, error } = await db.from("alerts").select("id, tipo, mensagem, piece_id, criado_em, resolvido_em, notificado, space:spaces(name)").eq("workspace_id", sid).order("criado_em", { ascending: false }).limit(200);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as unknown as AlertRow[];
  const abertos = rows.filter((a) => !a.resolvido_em);
  const historico = rows.filter((a) => a.resolvido_em);
  const when = (iso: string) => `${dayLabel(iso, TZ)} ${hourLabel(iso, TZ)}`;
  const Item = ({ a }: { a: AlertRow }) => (
    <li className={`min-w-0 p-4 ${a.resolvido_em ? "" : "bg-[#F04848]/10"}`}>
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge tone={a.resolvido_em ? "stone" : "red"}>{TIPO_ALERTA[a.tipo] ?? a.tipo}</Badge>
        {a.space && <Badge>{a.space.name}</Badge>}
        <Badge tone={a.resolvido_em ? "green" : "orange"}>{a.resolvido_em ? "Resolvido" : "Aberto"}</Badge>
      </div>
      <Link href={alertHref(a)} className="mt-2 block break-words text-[15px] leading-normal underline-offset-2 hover:underline">
        {a.mensagem}
      </Link>
      <p className="mt-1 text-xs text-stone-400">
        {when(a.criado_em)}
        {a.notificado && " · avisado no Telegram"}
        {a.resolvido_em && ` · resolvido ${when(a.resolvido_em)}`}
      </p>
    </li>
  );
  return (
    <div className="space-y-7 px-4 py-3">
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-4">
        {abertos.length === 0 ? (
          <section className="glass flex items-center gap-3 p-4 lg:p-5">
            <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#22C55E]/15 text-[#4ADE80]">
              ✓
            </span>
            <span className="min-w-0">
              <span className="block text-[15px] font-semibold">Nenhum alerta aberto</span>
              <span className="block text-sm text-stone-400">A checagem roda de hora em hora pelo Hermes e 1x por dia pela Vercel.</span>
            </span>
          </section>
        ) : (
          <section className="glass overflow-hidden lg:col-span-2">
            <SectionTitle className="px-4 pt-4">Abertos · {abertos.length}</SectionTitle>
            <ul className="divide-y divide-white/[0.07]">
              {abertos.map((a) => (
                <Item key={a.id} a={a} />
              ))}
            </ul>
          </section>
        )}
        <section className="glass space-y-3 p-4 lg:p-5">
          <SectionTitle>Onde você recebe</SectionTitle>
          <p className="flex items-center justify-between gap-3 text-sm">
            <span>Telegram</span>
            <span className="text-stone-400">pelo Hermes</span>
          </p>
          <NotificacoesBotao compact className="!text-sm !text-stone-100" />
        </section>
      </div>
      {historico.length > 0 && (
        <section>
          <SectionTitle className="mb-3">Histórico</SectionTitle>
          <ul className="glass divide-y divide-white/[0.07] overflow-hidden">
            {historico.map((a) => (
              <Item key={a.id} a={a} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
