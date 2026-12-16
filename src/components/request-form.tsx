"use client";

import { useActionState, useState } from "react";
import { createRequest, type FormState } from "@/app/(app)/actions";
import { TIPOS } from "@/lib/requests";
import { uploadToStorage } from "@/lib/upload";
import { btnGhost, btnPrimary, inputCls, labelCls } from "./ui";

type SpaceLite = { id: string; name: string; slug: string; timezone: string };
/** Pedido vindo de uma ideia do Radar: campos já preenchidos e a ideia a marcar ao salvar. */
export type RequestInitial = { ideia_id: string; space_id: string; tipo: string; titulo: string; briefing: string; links: string };

export function RequestForm({ spaces, initial }: { spaces: SpaceLite[]; initial?: RequestInitial }) {
  const [state, action, pending] = useActionState<FormState, FormData>(createRequest, null);
  const [spaceId, setSpaceId] = useState(initial?.space_id ?? spaces[0]?.id ?? "");
  const [anexos, setAnexos] = useState<string[]>([]);
  const [uploading, setUploading] = useState<string | null>(null);
  const space = spaces.find((s) => s.id === spaceId) ?? spaces[0];

  async function upload(files: FileList | null) {
    if (!files?.length || !space) return;
    for (const f of Array.from(files)) {
      setUploading(`Enviando ${f.name}…`);
      const r = await uploadToStorage(f, space.slug);
      if (!r.ok) return setUploading(`Erro: ${r.error}`);
      setAnexos((a) => [...a, r.ref]);
    }
    setUploading(null);
  }

  return (
    <form action={action} className="@container space-y-4">
      <input type="hidden" name="anexos" value={anexos.join("\n")} />
      {initial?.ideia_id && <input type="hidden" name="ideia_id" value={initial.ideia_id} />}
      <div className="grid grid-cols-1 gap-3 @sm:grid-cols-2">
        <div className="min-w-0">
          <label className={labelCls} htmlFor="tipo">
            Tipo
          </label>
          <select id="tipo" name="tipo" defaultValue={initial?.tipo ?? "reel_noticia"} className={inputCls}>
            {TIPOS.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
        <div className="min-w-0">
          <label className={labelCls} htmlFor="space_id">
            Espaço
          </label>
          <select id="space_id" name="space_id" value={spaceId} onChange={(e) => setSpaceId(e.target.value)} className={inputCls}>
            {spaces.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <label className={labelCls} htmlFor="titulo">
          Título (opcional)
        </label>
        <input id="titulo" name="titulo" maxLength={120} defaultValue={initial?.titulo} className={inputCls} placeholder="Se ficar vazio, usa a primeira linha do briefing" />
      </div>
      <div>
        <label className={labelCls} htmlFor="briefing">
          Briefing
        </label>
        <textarea id="briefing" name="briefing" required rows={initial ? 10 : 6} defaultValue={initial?.briefing} className={inputCls} placeholder="O que você quer, ângulo, gancho, tom…" />
      </div>
      <div>
        <label className={labelCls} htmlFor="links">
          Links (um por linha)
        </label>
        <textarea id="links" name="links" rows={3} defaultValue={initial?.links} className={`${inputCls} font-mono text-xs`} placeholder="https://…" />
      </div>
      <div>
        <span className={labelCls}>Anexos (opcional)</span>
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
        <label className={`${btnGhost} block cursor-pointer text-center`}>
          Enviar arquivo
          <input type="file" multiple className="sr-only" onChange={(e) => upload(e.target.files)} />
        </label>
        {uploading && <p className="mt-1 text-sm text-stone-300">{uploading}</p>}
      </div>
      <div className="grid grid-cols-1 gap-3 @sm:grid-cols-2 @sm:items-end">
        <div className="min-w-0">
          <label className={labelCls} htmlFor="horario_desejado">
            Horário desejado ({space?.timezone})
          </label>
          <input id="horario_desejado" name="horario_desejado" type="datetime-local" className={`${inputCls} min-w-0`} />
        </div>
        <label className="flex min-h-11 items-center gap-3 rounded-lg border border-stone-700 px-3 text-sm">
          <input type="checkbox" name="urgente" className="h-5 w-5 accent-red-500" />
          Urgente
        </label>
      </div>
      <button type="submit" disabled={pending || !!uploading} className={`${btnPrimary} w-full`}>
        {pending ? "Criando…" : "Criar pedido"}
      </button>
      {state?.error && <p className="text-sm text-red-300">{state.error}</p>}
    </form>
  );
}
