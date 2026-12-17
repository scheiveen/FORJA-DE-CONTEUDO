import { Suspense } from "react";
import { openAlerts } from "@/components/alertas";
import { HojeView, type EmProducao } from "@/components/hoje-view";
import { ListSkeleton, PageHeader } from "@/components/ui";
import { resolvePlanos, toViews, zernioProntos } from "@/lib/data";
import { readPlano } from "@/lib/plano";
import { notasCopyExec, passoDe } from "@/lib/hoje";
import {
  FORMAT_LABEL,
  STAGE_APPROVED,
  STAGE_SCHEDULED,
  STAGE_SCRIPT,
  STAGE_WAITING,
} from "@/lib/pieces";
import { toQueueItem } from "@/lib/queue";
import { latestReviews } from "@/lib/reviews";
import { STAGE_REVIEW } from "@/lib/revisor";
import { createClient } from "@/lib/supabase/server";
import { ativoId, spacesAtivos } from "@/lib/espaco-ativo";
import { dayLabel, dayRange, hourLabel, toLocalNaive } from "@/lib/time";
import type { Format } from "@/lib/zernio";

// Aprovar daqui copia a mídia do Storage para o Zernio (vídeo de até ~60 MB): limite do plano Hobby da Vercel.
export const maxDuration = 60;

export default function HojePage() {
  return (
    <main>
      <Suspense
        fallback={
          <>
            <PageHeader title="Hoje" />
            <ListSkeleton rows={5} />
          </>
        }
      >
        <Hoje />
      </Suspense>
    </main>
  );
}

const firstLine = (t: string | null | undefined) =>
  (t ?? "").trim().split(/\r?\n/)[0].slice(0, 140) || null;

/** Mais recente por chave (linhas já vêm do mais novo para o mais velho). */
function latestBy<T>(rows: T[] | null, key: (r: T) => string) {
  const m = new Map<string, T>();
  for (const r of rows ?? []) if (!m.has(key(r))) m.set(key(r), r);
  return m;
}

async function Hoje() {
  const db = await createClient();
  const sid = await ativoId();
  const spaces = await spacesAtivos();
  const tz = spaces[0]?.timezone ?? "America/Sao_Paulo";
  const hoje = dayRange("hoje", tz);
  const amanha = dayRange("amanha", tz);

  const [
    waitingQ,
    prodQ,
    schedQ,
    askQ,
    reqProdQ,
    approvedQ,
    scriptQ,
    alerts,
    { data: auth },
  ] = await Promise.all([
    db
      .from("pieces")
      .select("*").eq("space_id", sid)
      .eq("stage", STAGE_WAITING)
      .order("scheduled_at", { nullsFirst: false })
      .limit(30),
    db
      .from("pieces")
      .select("*").eq("space_id", sid)
      .in("stage", ["Produção", STAGE_REVIEW])
      .order("scheduled_at", { nullsFirst: false })
      .limit(30),
    db
      .from("pieces")
      .select("id, codigo, title, platforms, scheduled_at, space_id").eq("space_id", sid)
      .eq("stage", STAGE_SCHEDULED)
      .gte("scheduled_at", hoje.from.toISOString())
      .lt("scheduled_at", amanha.to.toISOString())
      .order("scheduled_at"),
    db
      .from("requests")
      .select("id, titulo").eq("workspace_id", sid)
      .eq("status", "aguardando_erick")
      .order("updated_at", { ascending: false })
      .limit(20),
    db
      .from("requests")
      .select("id, titulo, piece_ids, workspace_id").eq("workspace_id", sid)
      .eq("status", "em_producao")
      .order("updated_at", { ascending: false })
      .limit(20),
    // aprovadas que ainda não foram para o Zernio: sem horário primeiro
    db
      .from("pieces")
      .select("id, codigo, title, format, scheduled_at, space_id").eq("space_id", sid)
      .eq("stage", STAGE_APPROVED)
      .order("scheduled_at", { nullsFirst: true })
      .order("approved_at")
      .limit(30),
    // roteiros com plano esperando o Erick (os que voltaram com "Mudar" ficam com o Hermes)
    db
      .from("pieces")
      .select("id, codigo, title, plano").eq("space_id", sid)
      .eq("stage", STAGE_SCRIPT)
      .not("plano", "is", null)
      .is("adjustment_requested_at", null)
      .order("updated_at")
      .limit(20),
    openAlerts(db),
    db.auth.getUser(),
  ]);
  for (const r of [waitingQ, prodQ, schedQ, askQ, reqProdQ, approvedQ, scriptQ])
    if (r.error) throw new Error(r.error.message);
  const waiting = waitingQ.data ?? [];
  const prod = prodQ.data ?? [];
  const asks = askQ.data ?? [];

  // pedido em produção que já virou peça em Produção/Revisão aparece pela peça
  const prodIds = prod.map((p) => p.id);
  const reqProd = (reqProdQ.data ?? []).filter(
    (r) => !r.piece_ids.some((id) => prodIds.includes(id)),
  );

  // lista vazia em .in() volta vazio no PostgREST
  const [views, reviews, events, reqMsgs, linked] = await Promise.all([
    toViews(db, waiting, spaces),
    latestReviews(db, [...waiting.map((p) => p.id), ...prodIds]),
    db
      .from("piece_events")
      .select("piece_id, message, created_at")
      .in("piece_id", prodIds)
      .not("actor", "in", "(erick,cron)")
      .not("message", "is", null)
      .order("created_at", { ascending: false })
      .limit(200),
    db
      .from("request_messages")
      .select("request_id, texto, created_at")
      .in(
        "request_id",
        [...asks, ...reqProd].map((r) => r.id),
      )
      .eq("autor", "hermes")
      .order("created_at", { ascending: false })
      .limit(200),
    db
      .from("pieces")
      .select("id, stage").eq("space_id", sid)
      .in(
        "id",
        reqProd.flatMap((r) => r.piece_ids),
      ),
  ]);
  const lastEvent = latestBy(events.data, (e) => e.piece_id);
  const lastMsg = latestBy(reqMsgs.data, (m) => m.request_id);
  const linkedStage = new Map((linked.data ?? []).map((p) => [p.id, p.stage]));
  const tzOf = new Map(spaces.map((s) => [s.id, s.timezone]));
  const zernioOk = await zernioProntos(db, spaces);
  const nameOf = new Map(spaces.map((s) => [s.id, s.name]));

  const scripts = scriptQ.data ?? [];
  const planos = await resolvePlanos(
    db,
    scripts.map((p) => readPlano(p.plano)),
  );

  const now = new Date();
  const emProducao: EmProducao[] = [
    ...prod.map((p) => {
      const ev = lastEvent.get(p.id);
      const ptz = tzOf.get(p.space_id) ?? tz;
      return {
        key: p.id,
        href: `/pecas/${p.id}`,
        codigo: p.codigo,
        titulo: p.title,
        passo: passoDe(p.stage),
        msg: ev
          ? {
              texto: firstLine(ev.message),
              hora: hourLabel(ev.created_at, ptz),
            }
          : null,
        notas: notasCopyExec(reviews.get(p.id)?.medidas),
      };
    }),
    ...reqProd.map((r) => {
      const m = lastMsg.get(r.id);
      const passo = Math.max(
        0,
        ...r.piece_ids.map((id) => passoDe(linkedStage.get(id) ?? null)),
      );
      return {
        key: r.id,
        href: `/pedidos/${r.id}`,
        codigo: null,
        titulo: r.titulo,
        passo,
        msg: m
          ? {
              texto: firstLine(m.texto),
              hora: hourLabel(m.created_at, tzOf.get(r.workspace_id) ?? tz),
            }
          : null,
        notas: null,
      };
    }),
  ];

  const nome = (auth.user?.email ?? "").split("@")[0];
  const hora = Number(
    new Intl.DateTimeFormat("pt-BR", {
      hour: "numeric",
      hourCycle: "h23",
      timeZone: tz,
    }).format(now),
  );
  const saudacao =
    hora < 12 ? "Bom dia" : hora < 18 ? "Boa tarde" : "Boa noite";
  const data = new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: tz,
  })
    .format(now)
    .replace(/-feira/, "");
  const espaco = spaces.length === 1 ? ` · espaço ${spaces[0].name}` : "";
  const vencidas = waiting.filter(
    (p) => p.scheduled_at && new Date(p.scheduled_at) < now,
  ).length;

  return (
    <>
      <PageHeader
        title={
          nome
            ? `${saudacao}, ${nome.charAt(0).toUpperCase()}${nome.slice(1)}`
            : saudacao
        }
        subtitle={`${data.charAt(0).toUpperCase()}${data.slice(1)}${espaco}`}
      />
      <HojeView
        vencidas={vencidas}
        roteiros={scripts.flatMap((p, i) =>
          planos[i]
            ? [
                {
                  id: p.id,
                  codigo: p.codigo,
                  title: p.title,
                  plano: planos[i]!,
                },
              ]
            : [],
        )}
        alerts={alerts}
        asks={asks.map((r) => ({
          ...r,
          pergunta: lastMsg.get(r.id)?.texto ?? null,
        }))}
        items={views.map((v) => ({
          ...toQueueItem(v, now),
          review: reviews.get(v.id) ?? null,
        }))}
        aprovadas={(approvedQ.data ?? []).map((p) => {
          const ptz = tzOf.get(p.space_id) ?? tz;
          return {
            id: p.id,
            codigo: p.codigo,
            title: p.title,
            formatLabel: FORMAT_LABEL[p.format as Format] ?? p.format,
            hour: p.scheduled_at
              ? `${dayLabel(p.scheduled_at, ptz)} ${hourLabel(p.scheduled_at, ptz)}`
              : "Sem horário",
            when: p.scheduled_at
              ? toLocalNaive(new Date(p.scheduled_at), ptz).slice(0, 16)
              : "",
            semZernio: zernioOk.has(p.space_id) ? null : (nameOf.get(p.space_id) ?? null),
          };
        })}
        emProducao={emProducao}
        agendados={(schedQ.data ?? []).map((p) => {
          const ptz = tzOf.get(p.space_id) ?? tz;
          return {
            ...p,
            dia:
              new Date(p.scheduled_at!) < hoje.to
                ? "Hoje"
                : dayLabel(p.scheduled_at!, ptz),
            hora: hourLabel(p.scheduled_at!, ptz),
          };
        })}
      />
    </>
  );
}
