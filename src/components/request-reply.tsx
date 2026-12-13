"use client";

import { useState, useTransition } from "react";
import { replyRequest } from "@/app/(app)/actions";
import { btnPrimary, inputCls } from "./ui";

export function RequestReply({ requestId }: { requestId: string }) {
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const send = () =>
    start(async () => {
      const r = await replyRequest(requestId, text);
      setMsg({ ok: r.ok, text: r.message });
      if (r.ok) setText("");
    });
  return (
    <div className="space-y-2">
      <label htmlFor="resposta" className="sr-only">
        Responder ao Hermes
      </label>
      <textarea id="resposta" value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder="Responder ao Hermes…" className={inputCls} />
      <button type="button" onClick={send} disabled={pending || !text.trim()} className={`${btnPrimary} w-full`}>
        {pending ? "Enviando…" : "Enviar"}
      </button>
      {msg && (
        <p role="status" className={`text-sm ${msg.ok ? "text-emerald-300" : "text-red-300"}`}>
          {msg.text}
        </p>
      )}
    </div>
  );
}
