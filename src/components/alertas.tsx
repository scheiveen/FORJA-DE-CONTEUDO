import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { ativoId } from "@/lib/espaco-ativo";
import { HideOnHome } from "./hide-on-home";

export type AlertRow = { id: string; tipo: string; mensagem: string; piece_id: string | null; criado_em: string; resolvido_em: string | null; notificado: boolean; space: { name: string } | null };

export const TIPO_ALERTA: Record<string, string> = { conta_desconectada: "Conta desconectada", post_falhou: "Post falhou", post_atrasado: "Post atrasado", revisao_atrasada: "Revisão atrasada", integracao_erro: "Integração com erro" };

/** Para onde o alerta leva: a peça, se houver; conta vai para Espaços. */
export const alertHref = (a: Pick<AlertRow, "tipo" | "piece_id">) => (a.piece_id ? `/pecas/${a.piece_id}` : a.tipo === "conta_desconectada" || a.tipo === "integracao_erro" ? "/espacos" : "/alertas");

export function AlertStrip({ alerts }: { alerts: AlertRow[] }) {
  if (!alerts.length) return null;
  const [first] = alerts;
  const more = alerts.length - 1;
  return (
    <div className="px-3 pt-3">
      <div
        role="alert"
        className="flex min-h-[60px] items-center gap-2.5 rounded-[20px] border border-[rgba(255,140,140,0.35)] bg-[rgba(190,28,38,0.62)] py-2 pl-4 pr-2 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_10px_28px_rgba(120,10,20,0.35)] backdrop-blur-xl"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
          <path d="M12 3l9.5 16.5h-19L12 3z" />
          <path d="M12 10v4M12 17.5v.01" />
        </svg>
        <p className="min-w-0 flex-1 text-sm leading-snug">
          <strong className="font-semibold">{TIPO_ALERTA[first.tipo] ?? first.tipo}:</strong> <span className="break-words text-[#FDE2E2]">{first.mensagem}</span>
          {more > 0 && (
            <Link href="/alertas" className="ml-1 whitespace-nowrap font-semibold underline underline-offset-2">
              +{more} alerta{more > 1 ? "s" : ""}
            </Link>
          )}
        </p>
        <Link href={alertHref(first)} className="flex min-h-11 shrink-0 items-center rounded-full bg-white px-4 text-sm font-bold text-[#9F1D24]">
          {first.tipo === "conta_desconectada" || first.tipo === "integracao_erro" ? "Reconectar" : "Ver"}
        </Link>
      </div>
    </div>
  );
}

export async function openAlerts(db: Awaited<ReturnType<typeof createClient>>) {
  const sid = await ativoId();
  const { data } = await db
    .from("alerts")
    .select("id, tipo, mensagem, piece_id, criado_em, resolvido_em, notificado, space:spaces(name)").eq("workspace_id", sid)
    .is("resolvido_em", null)
    .order("criado_em", { ascending: false })
    .limit(50);
  return (data ?? []) as unknown as AlertRow[];
}

/** Faixa vermelha no topo das telas com os alertas abertos (na Hoje eles já estão em "Precisa de você"). */
export async function AlertasBar() {
  return (
    <HideOnHome>
      <AlertStrip alerts={await openAlerts(await createClient())} />
    </HideOnHome>
  );
}
