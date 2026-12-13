import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

export type AlertRow = { id: string; tipo: string; mensagem: string; piece_id: string | null; criado_em: string; resolvido_em: string | null; notificado: boolean; space: { name: string } | null };

export const TIPO_ALERTA: Record<string, string> = { conta_desconectada: "Conta desconectada", post_falhou: "Post falhou", post_atrasado: "Post atrasado" };

/** Para onde o alerta leva: a peça, se houver; conta vai para Espaços. */
export const alertHref = (a: Pick<AlertRow, "tipo" | "piece_id">) => (a.piece_id ? `/pecas/${a.piece_id}` : a.tipo === "conta_desconectada" ? "/espacos" : "/alertas");

export function AlertStrip({ alerts }: { alerts: AlertRow[] }) {
  if (!alerts.length) return null;
  const shown = alerts.slice(0, 3);
  return (
    <div role="alert" className="border-b border-red-500/40 bg-red-600/20 px-4 py-2 text-sm text-red-100">
      <ul className="space-y-1">
        {shown.map((a) => (
          <li key={a.id} className="flex min-w-0 items-baseline gap-2">
            <span className="shrink-0 font-semibold">{TIPO_ALERTA[a.tipo] ?? a.tipo}</span>
            <Link href={alertHref(a)} className="min-w-0 truncate underline underline-offset-2" title={a.mensagem}>
              {a.mensagem}
            </Link>
          </li>
        ))}
      </ul>
      {alerts.length > shown.length && (
        <Link href="/alertas" className="mt-1 inline-block text-xs underline underline-offset-2">
          + {alerts.length - shown.length} alerta{alerts.length - shown.length > 1 ? "s" : ""} aberto{alerts.length - shown.length > 1 ? "s" : ""}
        </Link>
      )}
    </div>
  );
}

/** Faixa vermelha no topo de todas as telas com os alertas abertos. */
export async function AlertasBar() {
  const db = await createClient();
  const { data } = await db
    .from("alerts")
    .select("id, tipo, mensagem, piece_id, criado_em, resolvido_em, notificado, space:spaces(name)")
    .is("resolvido_em", null)
    .order("criado_em", { ascending: false })
    .limit(50);
  return <AlertStrip alerts={(data ?? []) as unknown as AlertRow[]} />;
}
