"use client";

import { usePathname } from "next/navigation";
import { useActionState, useRef, useState } from "react";
import { createRequest, type FormState } from "@/app/(app)/actions";
import { uploadToStorage } from "@/lib/upload";
import { appendText, MicButton } from "./mic";
import { btnGhost, btnPrimary, inputCls, labelCls } from "./ui";

type SpaceLite = { id: string; name: string; slug: string; timezone: string };

// no chat o campo de mensagem fica no mesmo canto; o formulário completo já é a própria tela
const HIDE = ["/hermes", "/pedidos/novo"];

/** "+ Pedido" em todas as telas: o que quer, link/anexo e horário opcionais. O formulário completo segue em Pedidos. */
export function FabPedido({ spaces }: { spaces: SpaceLite[] }) {
  const path = usePathname();
  if (HIDE.some((h) => path.startsWith(h))) return null;
  // key: criar o pedido navega para ele; a folha remonta fechada
  return <Fab key={path} spaces={spaces} />;
}

function Fab({ spaces }: { spaces: SpaceLite[] }) {
  const dlg = useRef<HTMLDialogElement>(null);
  const [state, action, pending] = useActionState<FormState, FormData>(createRequest, null);
  const [spaceId, setSpaceId] = useState(spaces[0].id);
  const [briefing, setBriefing] = useState("");
  const [anexos, setAnexos] = useState<string[]>([]);
  const [uploading, setUploading] = useState<string | null>(null);
  const space = spaces.find((s) => s.id === spaceId) ?? spaces[0];

  async function upload(files: FileList | null) {
    for (const f of Array.from(files ?? [])) {
      setUploading(`Enviando ${f.name}…`);
      const r = await uploadToStorage(f, space.slug);
      if (!r.ok) return setUploading(`Erro: ${r.error}`);
      setAnexos((a) => [...a, r.ref]);
    }
    setUploading(null);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => dlg.current?.showModal()}
        className="fixed bottom-[calc(92px+env(safe-area-inset-bottom))] right-4 z-30 inline-flex h-14 items-center gap-1.5 rounded-full bg-gradient-to-b from-accent-500 to-accent-600 pl-4 pr-5 text-[15px] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_10px_28px_rgba(46,107,255,0.45)] lg:bottom-6 lg:right-6"
      >
        <span aria-hidden className="text-2xl leading-none">
          +
        </span>
        Pedido
      </button>

      <dialog
        ref={dlg}
        aria-label="Novo pedido"
        onClick={(e) => e.target === dlg.current && dlg.current?.close()}
        className="mx-auto mb-0 mt-auto max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-[28px] border border-white/10 bg-[#141417] p-0 text-stone-100 backdrop:bg-black/70 lg:mb-auto lg:rounded-[28px]"
      >
        <form action={action} className="space-y-4 p-4 pb-[calc(16px+env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Novo pedido</h2>
            <button type="button" onClick={() => dlg.current?.close()} aria-label="Fechar" className="flex size-11 items-center justify-center rounded-full bg-white/10 text-xl">
              ×
            </button>
          </div>
          <input type="hidden" name="tipo" value="outro" />
          <input type="hidden" name="anexos" value={anexos.join("\n")} />
          {spaces.length > 1 ? (
            <select name="space_id" value={spaceId} onChange={(e) => setSpaceId(e.target.value)} aria-label="Espaço" className={inputCls}>
              {spaces.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          ) : (
            <input type="hidden" name="space_id" value={spaceId} />
          )}
          <div>
            <label htmlFor="fab-briefing" className={labelCls}>
              O que você quer?
            </label>
            <div className="flex items-start gap-2">
              <textarea
                id="fab-briefing"
                name="briefing"
                required
                rows={4}
                value={briefing}
                onChange={(e) => setBriefing(e.target.value)}
                placeholder="Ex.: reel sobre a notícia X, tom sério, gancho com o número."
                className={inputCls}
              />
              <MicButton onText={(t) => setBriefing((b) => appendText(b, t))} />
            </div>
          </div>
          <div>
            <label htmlFor="fab-links" className={labelCls}>
              Link (opcional)
            </label>
            <input id="fab-links" name="links" type="url" inputMode="url" placeholder="https://…" className={inputCls} />
          </div>
          <div>
            {anexos.length > 0 && (
              <ul className="mb-2 space-y-1 text-xs">
                {anexos.map((a) => (
                  <li key={a} className="flex items-center gap-2 rounded-lg bg-stone-900 px-2 py-1.5">
                    <span className="min-w-0 flex-1 truncate font-mono">{a.split("/").pop()}</span>
                    <button type="button" className="min-h-8 shrink-0 px-2 text-stone-400 underline" onClick={() => setAnexos((l) => l.filter((x) => x !== a))}>
                      remover
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <label className={`${btnGhost} w-full cursor-pointer`}>
              Anexar arquivo (opcional)
              <input type="file" multiple className="sr-only" onChange={(e) => upload(e.target.files)} />
            </label>
            {uploading && <p className="mt-1 text-sm text-stone-300">{uploading}</p>}
          </div>
          <div>
            <label htmlFor="fab-horario" className={labelCls}>
              Para quando (opcional)
            </label>
            <input id="fab-horario" name="horario_desejado" type="datetime-local" className={`${inputCls} min-w-0`} />
          </div>
          <button type="submit" disabled={pending || !!uploading || !briefing.trim()} className={`${btnPrimary} w-full`}>
            {pending ? "Enviando…" : "Enviar pedido"}
          </button>
          {state?.error && <p className="text-sm text-red-300">{state.error}</p>}
        </form>
      </dialog>
    </>
  );
}
