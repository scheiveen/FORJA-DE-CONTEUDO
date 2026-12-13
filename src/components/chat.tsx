"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { markChatRead, sendChat } from "@/app/(app)/actions";
import { dayLabel, hourLabel } from "@/lib/time";
import { uploadToStorage } from "@/lib/upload";
import { NavIcon } from "./bottom-nav";
import { btnGhost, btnPrimary, inputCls } from "./ui";

type Contexto = { tipo: "peca" | "pedido"; id: string; titulo: string };
export type ChatMsg = { id: string; autor: string; texto: string; created_at: string; contexto: Contexto | null; anexos: { nome: string; url: string | null }[] };

function ContextChip({ c, onRemove }: { c: Contexto; onRemove?: () => void }) {
  const href = c.tipo === "peca" ? `/pecas/${c.id}` : `/pedidos/${c.id}`;
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-accent-500/30 bg-accent-500/12 py-1 pl-2.5 pr-1 text-xs font-medium text-accent-200">
      <NavIcon name={c.tipo === "peca" ? "pecas" : "pedidos"} size={14} />
      <Link href={href} className="min-w-0 truncate">
        {c.tipo === "peca" ? "Peça" : "Pedido"}: {c.titulo}
      </Link>
      {onRemove ? (
        <button type="button" onClick={onRemove} aria-label="Tirar o contexto" className="flex size-6 shrink-0 items-center justify-center rounded-full text-accent-200 hover:bg-white/10">
          ×
        </button>
      ) : (
        <span className="w-1" />
      )}
    </span>
  );
}

/** Mensagens em ordem; rola até o fim quando chega mensagem nova e zera o badge de respostas novas. */
export function ChatThread({ messages, tz, esperando, temNova }: { messages: ChatMsg[]; tz: string; esperando: boolean; temNova: boolean }) {
  const end = useRef<HTMLDivElement>(null);
  const last = messages.at(-1)?.id;
  useEffect(() => end.current?.scrollIntoView({ block: "end" }), [last, esperando]);
  useEffect(() => {
    if (temNova) markChatRead();
  }, [temNova, last]);

  return (
    <div className="flex-1 px-4 py-4">
      {messages.length === 0 && (
        <div className="glass mx-auto max-w-md p-5 text-center text-sm text-stone-300">
          Converse com o Hermes sobre qualquer coisa: uma peça, um pedido, uma ideia. Ele lê e responde em poucos minutos.
        </div>
      )}
      <ol className="mx-auto max-w-3xl space-y-3">
        {messages.map((m) => {
          const eu = m.autor === "erick";
          return (
            <li key={m.id} className={`flex ${eu ? "justify-end" : "justify-start"}`}>
              <div
                className={`min-w-0 max-w-[85%] space-y-2 rounded-[20px] px-3.5 py-2.5 text-[15px] ${eu ? "rounded-br-md bg-gradient-to-b from-accent-500 to-accent-600 text-white" : "glass rounded-bl-md !rounded-[20px] text-stone-100"}`}
              >
                {m.contexto && <ContextChip c={m.contexto} />}
                <p className="whitespace-pre-wrap break-words">{m.texto}</p>
                {m.anexos.length > 0 && (
                  <ul className="space-y-1 text-xs">
                    {m.anexos.map((a) => (
                      <li key={a.nome} className="min-w-0">
                        {a.url ? (
                          <a href={a.url} target="_blank" rel="noreferrer" className="block truncate underline underline-offset-2">
                            📎 {a.nome}
                          </a>
                        ) : (
                          <span className="block truncate opacity-60">📎 {a.nome} (não encontrado)</span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                <p className={`text-right text-[11px] ${eu ? "text-white/70" : "text-stone-400"}`}>
                  {eu ? "Você" : "Hermes"} · {dayLabel(m.created_at, tz)} {hourLabel(m.created_at, tz)}
                </p>
              </div>
            </li>
          );
        })}
        {esperando && (
          <li role="status" className="flex items-center gap-2 text-sm text-stone-400">
            <span aria-hidden className="size-2 animate-pulse rounded-full bg-accent-400" />
            Hermes vai responder em ~1–3 min
          </li>
        )}
      </ol>
      <div ref={end} />
    </div>
  );
}

type SpaceLite = { id: string; name: string; slug: string };

/** Campo de texto + anexo. Fica preso acima do menu inferior no celular. */
export function ChatComposer({ contexto: inicial, spaces, spaceId }: { contexto: Contexto | null; spaces: SpaceLite[]; spaceId: string | null }) {
  const [contexto, setContexto] = useState(inicial);
  const [texto, setTexto] = useState("");
  const [anexos, setAnexos] = useState<string[]>([]);
  const [space, setSpace] = useState(spaceId ?? spaces[0]?.id ?? "");
  const [status, setStatus] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const slug = spaces.find((s) => s.id === (contexto ? (spaceId ?? space) : space))?.slug ?? spaces[0]?.slug ?? "chat";

  async function upload(files: FileList | null) {
    for (const f of Array.from(files ?? [])) {
      setStatus(`Enviando ${f.name}…`);
      const r = await uploadToStorage(f, slug);
      if (!r.ok) return setStatus(`Erro: ${r.error}`);
      setAnexos((a) => [...a, r.ref]);
    }
    setStatus(null);
  }

  const send = () =>
    start(async () => {
      const r = await sendChat({ texto, anexos, piece_id: contexto?.tipo === "peca" ? contexto.id : null, request_id: contexto?.tipo === "pedido" ? contexto.id : null, space_id: space || null });
      if (!r.ok) return setStatus(r.message);
      setTexto("");
      setAnexos([]);
      setStatus(null);
    });

  return (
    <div className="sticky bottom-[calc(92px+env(safe-area-inset-bottom))] z-10 px-3 pb-2 lg:bottom-0 lg:px-4 lg:pb-4">
      <div className="glass mx-auto max-w-3xl space-y-2 p-2.5">
        {(contexto || (!contexto && spaces.length > 1)) && (
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {contexto ? (
              <ContextChip c={contexto} onRemove={() => setContexto(null)} />
            ) : (
              <>
                <label htmlFor="chat-space" className="text-xs text-stone-400">
                  Espaço
                </label>
                <select id="chat-space" value={space} onChange={(e) => setSpace(e.target.value)} className="min-h-9 rounded-full border border-stone-700 bg-stone-900 px-3 text-xs">
                  {spaces.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>
        )}
        {anexos.length > 0 && (
          <ul className="flex flex-wrap gap-1.5 text-xs">
            {anexos.map((a) => (
              <li key={a} className="flex max-w-full items-center gap-1 rounded-full bg-stone-800 py-1 pl-2.5 pr-1">
                <span className="min-w-0 truncate font-mono">{a.split("/").pop()}</span>
                <button
                  type="button"
                  aria-label="Remover anexo"
                  className="flex size-6 shrink-0 items-center justify-center rounded-full hover:bg-white/10"
                  onClick={() => setAnexos((l) => l.filter((x) => x !== a))}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-end gap-2">
          <label className={`${btnGhost} flex !min-h-11 !w-11 shrink-0 cursor-pointer items-center justify-center !px-0`} title="Anexar arquivo">
            <span aria-hidden className="text-lg leading-none">
              ＋
            </span>
            <span className="sr-only">Anexar arquivo</span>
            <input type="file" multiple className="sr-only" onChange={(e) => upload(e.target.files)} />
          </label>
          <label htmlFor="chat-texto" className="sr-only">
            Mensagem para o Hermes
          </label>
          <textarea
            id="chat-texto"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && texto.trim()) send();
            }}
            rows={1}
            placeholder="Mensagem…"
            className={`${inputCls} max-h-40 min-h-11 flex-1 resize-none !rounded-[22px] [field-sizing:content]`}
          />
          <button type="button" onClick={send} disabled={pending || !!status?.startsWith("Enviando") || !texto.trim()} className={`${btnPrimary} !min-h-11 shrink-0 !px-4`}>
            {pending ? "…" : "Enviar"}
          </button>
        </div>
        {status && (
          <p role="status" className="px-1 text-sm text-stone-300">
            {status}
          </p>
        )}
      </div>
    </div>
  );
}
