import Link from "next/link";
import { setRequestStatus } from "@/app/(app)/actions";
import { FORMAT_LABEL } from "@/lib/pieces";
import { STATUSES } from "@/lib/requests";
import { dayLabel, hourLabel } from "@/lib/time";
import type { Format } from "@/lib/zernio";
import { ExcluirPedido } from "./excluir";
import { RequestReply } from "./request-reply";
import { RequestBadges } from "./request-ui";
import { Badge, btnGhost, Codigo, inputCls } from "./ui";

const h2 = "mb-2 text-sm font-semibold uppercase tracking-wide text-stone-400";

export type RequestDetailProps = {
  r: { id: string; titulo: string; tipo: string; status: string; prioridade: string; briefing: string; links: string[]; horario_desejado: string | null; created_at: string; spaceName: string | null };
  tz: string;
  anexos: { ref: string; url: string | null }[];
  pieces: { id: string; codigo: string; title: string; format: string; stage: string }[];
  messages: { id: string; autor: string; texto: string; created_at: string }[];
};

/** Detalhe do pedido: dados e peças à esquerda, conversa com o Hermes à direita (uma coluna no celular). */
export function RequestDetail({ r, tz, anexos, pieces, messages }: RequestDetailProps) {
  const when = (iso: string) => `${dayLabel(iso, tz)} ${hourLabel(iso, tz)}`;

  return (
    <div className="grid grid-cols-1 gap-6 px-4 py-4 md:grid-cols-2 md:items-start">
      <div className="min-w-0 space-y-5">
        <section className="glass p-3">
          <RequestBadges r={r} />
          <h2 className="mt-2 break-words text-lg font-semibold leading-snug">{r.titulo}</h2>
          <p className="mt-1 text-xs text-stone-400">
            pedido {when(r.created_at)}
            {r.horario_desejado && ` · para ${when(r.horario_desejado)}`}
          </p>
          {r.briefing && <p className="mt-3 whitespace-pre-wrap break-words text-sm text-stone-200">{r.briefing}</p>}
        </section>

        {r.links.length > 0 && (
          <section>
            <h3 className={h2}>Links</h3>
            <ul className="space-y-1 text-sm">
              {r.links.map((l) => (
                <li key={l} className="min-w-0">
                  <a href={l} target="_blank" rel="noreferrer" className="block truncate text-accent-300 underline underline-offset-2" title={l}>
                    {l}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        {anexos.length > 0 && (
          <section>
            <h3 className={h2}>Anexos</h3>
            <ul className="space-y-1 text-sm">
              {anexos.map((a) => (
                <li key={a.ref} className="min-w-0">
                  {a.url ? (
                    <a href={a.url} target="_blank" rel="noreferrer" className="block truncate text-accent-300 underline underline-offset-2">
                      {a.ref.split("/").pop()}
                    </a>
                  ) : (
                    <span className="block truncate text-stone-500">{a.ref.split("/").pop()} (não encontrado)</span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <h3 className={h2}>Peças geradas</h3>
          {pieces.length ? (
            <ul className="divide-y divide-stone-800 glass">
              {pieces.map((p) => (
                <li key={p.id}>
                  <Link href={`/pecas/${p.id}`} className="flex min-h-11 items-center gap-2 px-3 py-2">
                    <span className="min-w-0 flex-1 truncate font-medium">
                      <Codigo c={p.codigo} />
                      {p.title}
                    </span>
                    <Badge tone="sky">{FORMAT_LABEL[p.format as Format] ?? p.format}</Badge>
                    <Badge>{p.stage}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-stone-500">Nenhuma ainda. O Hermes vincula em POST /api/hermes/requests/{"{id}"}/pieces.</p>
          )}
        </section>

        <form action={setRequestStatus.bind(null, r.id)} className="flex gap-2">
          <label htmlFor="status" className="sr-only">
            Status
          </label>
          <select id="status" name="status" defaultValue={r.status} className={`${inputCls} min-w-0 flex-1`}>
            {STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
          <button className={`${btnGhost} shrink-0`}>Mudar status</button>
        </form>

        <ExcluirPedido id={r.id} titulo={r.titulo} pecas={pieces.length} />
      </div>

      <section className="min-w-0 md:sticky md:top-16">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className={`${h2} !mb-0`}>Conversa com o Hermes</h3>
          <Link href={`/hermes?pedido=${r.id}`} className="flex min-h-11 items-center text-sm font-medium text-accent-300">
            Conversar sobre este pedido
          </Link>
        </div>
        <ol className="mb-3 space-y-2">
          {messages.length === 0 && <li className="text-sm text-stone-500">Sem mensagens ainda.</li>}
          {messages.map((m) => (
            <li key={m.id} className={`flex ${m.autor === "erick" ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${m.autor === "erick" ? "rounded-br-sm bg-accent-500/20 text-accent-50" : "rounded-bl-sm bg-stone-800 text-stone-100"}`}>
                <p className="whitespace-pre-wrap break-words">{m.texto}</p>
                <p className="mt-1 text-right text-[10px] text-stone-400">
                  {m.autor === "erick" ? "Você" : "Hermes"} · {when(m.created_at)}
                </p>
              </div>
            </li>
          ))}
        </ol>
        <RequestReply requestId={r.id} />
      </section>
    </div>
  );
}
