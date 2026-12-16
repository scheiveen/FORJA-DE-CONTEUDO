import Link from "next/link";
import { STATUS_LABEL, TIPO_LABEL, type Status, type Tipo } from "@/lib/requests";
import { dayLabel, hourLabel } from "@/lib/time";
import { Badge } from "./ui";

export const STATUS_TONE: Record<Status, "orange" | "stone" | "sky" | "green" | "red"> = {
  aguardando_erick: "orange",
  na_fila: "stone",
  em_producao: "sky",
  concluido: "green",
  cancelado: "stone",
};

export type RequestRow = {
  id: string;
  titulo: string;
  tipo: string;
  status: string;
  prioridade: string;
  horario_desejado: string | null;
  created_at: string;
  piece_ids: string[];
  spaceName: string | null;
  tz: string;
};

export function RequestBadges({ r }: { r: Pick<RequestRow, "tipo" | "status" | "prioridade" | "spaceName"> }) {
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {r.prioridade === "urgente" && <Badge tone="red">Urgente</Badge>}
      <Badge tone={STATUS_TONE[r.status as Status] ?? "stone"}>{STATUS_LABEL[r.status as Status] ?? r.status}</Badge>
      <Badge tone="sky">{TIPO_LABEL[r.tipo as Tipo] ?? r.tipo}</Badge>
      {r.spaceName && <Badge>{r.spaceName}</Badge>}
    </span>
  );
}

export function RequestCard({ r, action }: { r: RequestRow; action?: React.ReactNode }) {
  const card = (
    <Link href={`/pedidos/${r.id}`} className={`block min-w-0 glass p-3 hover:border-stone-700 ${action ? "pr-12" : ""}`}>
      <RequestBadges r={r} />
      <p className="mt-1.5 line-clamp-2 break-words font-semibold" title={r.titulo}>
        {r.titulo}
      </p>
      <p className="mt-1 text-xs text-stone-400">
        {r.horario_desejado ? `para ${dayLabel(r.horario_desejado, r.tz)} ${hourLabel(r.horario_desejado, r.tz)} · ` : ""}
        pedido {dayLabel(r.created_at, r.tz)} {hourLabel(r.created_at, r.tz)}
        {r.piece_ids.length > 0 && ` · ${r.piece_ids.length} peça${r.piece_ids.length > 1 ? "s" : ""}`}
      </p>
    </Link>
  );
  if (!action) return card;
  return (
    <div className="relative min-w-0">
      {card}
      <div className="absolute right-1.5 top-1.5">{action}</div>
    </div>
  );
}
