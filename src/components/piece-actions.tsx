"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { approvePiece, requestAdjustment, schedulePiece } from "@/app/(app)/actions";
import { appendText, MicButton } from "./mic";
import { btnGhost, btnPrimary, inputCls, labelCls } from "./ui";

/**
 * Aprovar em 1 toque; Ajustar abre o texto (com ditado) ali mesmo e envia direto.
 * Peça sem horário: Aprovar só muda a etapa. Peça Aprovada (`approved`): Agendar abre data/hora e "Postar agora".
 * `when` = horário local da peça ("YYYY-MM-DDTHH:mm", vazio = sem horário).
 */
export function ApproveAdjust({
  pieceId,
  scheduled,
  approved = false,
  when = "",
  semZernio = null,
}: {
  pieceId: string;
  scheduled: boolean;
  approved?: boolean;
  when?: string;
  /** nome do espaço sem Zernio conectado: o que publica fica desabilitado, com aviso */
  semZernio?: string | null;
}) {
  // Aprovar sem horário só muda a etapa (não publica): continua liberado
  const bloqueado = !!semZernio && !scheduled && (approved || !!when);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [picking, setPicking] = useState(false);
  const [date, setDate] = useState(when);
  const [confirmNow, setConfirmNow] = useState(false);

  const approve = () =>
    start(async () => {
      const r = await approvePiece(pieceId);
      setMsg({ ok: r.ok, text: r.message });
    });
  const schedule = (agora: boolean) =>
    start(async () => {
      const r = await schedulePiece(pieceId, agora ? null : date, agora);
      setMsg({ ok: r.ok, text: r.message });
      setConfirmNow(false);
      if (r.ok) setPicking(false);
    });
  const ask = () =>
    start(async () => {
      const r = await requestAdjustment(pieceId, note);
      setMsg({ ok: r.ok, text: r.message });
      if (r.ok) {
        setOpen(false);
        setNote("");
      }
    });

  return (
    <div>
      {open ? (
        <div className="space-y-2">
          <div className="flex items-start gap-2">
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="O que precisa mudar? Escreva ou dite." aria-label="O que precisa mudar" className={inputCls} autoFocus />
            <MicButton onText={(t) => setNote((n) => appendText(n, t))} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className={btnGhost} onClick={() => setOpen(false)} disabled={pending}>
              Cancelar
            </button>
            <button type="button" className={btnPrimary} onClick={ask} disabled={pending || !note.trim()}>
              {pending ? "Enviando…" : "Enviar ajuste"}
            </button>
          </div>
        </div>
      ) : picking ? (
        <div className="space-y-2">
          <label className="block min-w-0">
            <span className={labelCls}>Data e hora</span>
            <input type="datetime-local" value={date} onChange={(e) => setDate(e.target.value)} className={`${inputCls} min-w-0`} />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className={btnGhost} onClick={() => (confirmNow ? schedule(true) : setConfirmNow(true))} disabled={pending}>
              {confirmNow ? "Confirmar agora" : "Postar agora"}
            </button>
            <button type="button" className={btnPrimary} onClick={() => schedule(false)} disabled={pending || !date}>
              {pending ? "Enviando…" : "Agendar"}
            </button>
          </div>
          <button
            type="button"
            className="flex min-h-11 w-full items-center justify-center text-sm text-stone-400"
            onClick={() => {
              setPicking(false);
              setConfirmNow(false);
            }}
            disabled={pending}
          >
            Cancelar
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className={`${btnGhost} min-h-14 text-base lg:min-h-12`} onClick={() => setOpen(true)} disabled={pending}>
            Ajustar
          </button>
          {approved ? (
            <button type="button" className={`${btnPrimary} min-h-14 text-base lg:min-h-12`} onClick={() => setPicking(true)} disabled={pending || bloqueado}>
              Agendar
            </button>
          ) : (
            <button type="button" className={`${btnPrimary} min-h-14 text-base lg:min-h-12`} onClick={approve} disabled={pending || scheduled || bloqueado}>
              {scheduled ? "Agendada ✓" : pending ? (when ? "Agendando…" : "Aprovando…") : "Aprovar"}
            </button>
          )}
        </div>
      )}
      {bloqueado && (
        <p className="mt-2 break-words text-sm text-amber-300">
          {semZernio} não tem o Zernio conectado.{" "}
          <Link href="/espacos" className="underline underline-offset-4">
            Conectar em Espaços → Integrações
          </Link>
        </p>
      )}
      {msg && (
        <p role="status" className={`mt-2 break-words text-sm ${msg.ok ? "text-emerald-300" : "text-red-300"}`}>
          {msg.text}
        </p>
      )}
    </div>
  );
}

/** Copia a legenda para colar no Instagram. */
export function CopyCaption({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={`${btnGhost} min-h-11 px-4 text-sm`}
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 2000);
      }}
    >
      {done ? "Copiada ✓" : "Copiar legenda"}
    </button>
  );
}
