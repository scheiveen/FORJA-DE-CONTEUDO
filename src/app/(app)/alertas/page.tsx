import Link from "next/link";
import { Suspense } from "react";
import { alertHref, TIPO_ALERTA, type AlertRow } from "@/components/alertas";
import { Badge, Empty, ListSkeleton, PageHeader } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { dayLabel, hourLabel } from "@/lib/time";

export default function AlertasPage() {
  return (
    <main>
      <PageHeader title="Alertas" />
      <Suspense fallback={<ListSkeleton />}>
        <Alertas />
      </Suspense>
    </main>
  );
}

const TZ = "America/Sao_Paulo";

async function Alertas() {
  const db = await createClient();
  const { data, error } = await db.from("alerts").select("id, tipo, mensagem, piece_id, criado_em, resolvido_em, notificado, space:spaces(name)").order("criado_em", { ascending: false }).limit(200);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as unknown as AlertRow[];
  if (!rows.length) return <Empty>Nenhum alerta. A checagem roda de hora em hora pelo Hermes e 1x por dia pela Vercel.</Empty>;
  const when = (iso: string) => `${dayLabel(iso, TZ)} ${hourLabel(iso, TZ)}`;
  return (
    <ul className="grid grid-cols-1 gap-3 px-4 py-3 md:grid-cols-2">
      {rows.map((a) => (
        <li key={a.id} className={`min-w-0 rounded-xl border p-3 ${a.resolvido_em ? "border-stone-800 bg-stone-900/40" : "border-red-500/40 bg-red-600/10"}`}>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={a.resolvido_em ? "stone" : "red"}>{TIPO_ALERTA[a.tipo] ?? a.tipo}</Badge>
            {a.space && <Badge>{a.space.name}</Badge>}
            <Badge tone={a.resolvido_em ? "green" : "orange"}>{a.resolvido_em ? "Resolvido" : "Aberto"}</Badge>
            {a.notificado && <Badge>Avisado no Telegram</Badge>}
          </div>
          <Link href={alertHref(a)} className="mt-2 block break-words text-sm underline-offset-2 hover:underline">
            {a.mensagem}
          </Link>
          <p className="mt-1 text-xs text-stone-400">
            aberto {when(a.criado_em)}
            {a.resolvido_em && ` · resolvido ${when(a.resolvido_em)}`}
          </p>
        </li>
      ))}
    </ul>
  );
}
