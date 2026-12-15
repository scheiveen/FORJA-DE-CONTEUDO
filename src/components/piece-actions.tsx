"use client";

import { useState, useTransition } from "react";
import { approvePiece, requestAdjustment } from "@/app/(app)/actions";
import { appendText, MicButton } from "./mic";
import { btnGhost, btnPrimary, inputCls } from "./ui";

/** Aprovar em 1 toque; Ajustar abre o texto (com ditado) ali mesmo e envia direto. */
export function ApproveAdjust({ pieceId, scheduled }: { pieceId: string; scheduled: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");

  const approve = () =>
    start(async () => {
      const r = await approvePiece(pieceId);
      setMsg({ ok: r.ok, text: r.message });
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
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className={`${btnGhost} min-h-14 text-base lg:min-h-12`} onClick={() => setOpen(true)} disabled={pending}>
            Ajustar
          </button>
          <button type="button" className={`${btnPrimary} min-h-14 text-base lg:min-h-12`} onClick={approve} disabled={pending || scheduled}>
            {scheduled ? "Agendada ✓" : pending ? "Agendando…" : "Aprovar"}
          </button>
        </div>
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
