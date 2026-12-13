"use client";

import { useActionState, useState } from "react";
import { savePiece, type FormState } from "@/app/(app)/actions";
import { uploadToStorage } from "@/lib/upload";
import { btnGhost, btnPrimary, inputCls, labelCls } from "./ui";

export type SpaceOption = { id: string; name: string; slug: string; stages: string[]; timezone: string };
export type PieceFormValues = {
  id?: string;
  space_id: string;
  title: string;
  format: string;
  platforms: string[];
  mode: string;
  scheduled_local: string; // YYYY-MM-DDTHH:mm no fuso do espaço
  caption: string;
  youtube_title: string;
  cover_url: string;
  media: string; // uma URL por linha
  stage: string;
  notes: string;
};

export function PieceForm({ spaces, initial }: { spaces: SpaceOption[]; initial: PieceFormValues }) {
  const [state, action, pending] = useActionState<FormState, FormData>(savePiece, null);
  const [spaceId, setSpaceId] = useState(initial.space_id);
  const [media, setMedia] = useState(initial.media);
  const [cover, setCover] = useState(initial.cover_url);
  const [uploading, setUploading] = useState<string | null>(null);
  const space = spaces.find((s) => s.id === spaceId) ?? spaces[0];

  async function upload(files: FileList | null, target: "media" | "cover") {
    if (!files?.length || !space) return;
    const added: string[] = [];
    for (const f of Array.from(files)) {
      setUploading(`Enviando ${f.name}…`);
      const r = await uploadToStorage(f, space.slug);
      if (!r.ok) {
        setUploading(`Erro: ${r.error}`);
        return;
      }
      added.push(r.ref);
    }
    setUploading(null);
    if (target === "cover") setCover(added[0]);
    else setMedia((m) => [m.trim(), ...added].filter(Boolean).join("\n"));
  }

  return (
    <form action={action} className="@container space-y-4">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <div>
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
      <div>
        <label className={labelCls} htmlFor="title">
          Título
        </label>
        <input id="title" name="title" defaultValue={initial.title} required className={inputCls} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelCls} htmlFor="format">
            Formato
          </label>
          <select id="format" name="format" defaultValue={initial.format} className={inputCls}>
            <option value="reel">Reel</option>
            <option value="carrossel">Carrossel</option>
            <option value="short">Short</option>
            <option value="story">Story</option>
          </select>
        </div>
        {!initial.id && (
          <div className="col-span-2">
            <label className={labelCls} htmlFor="material">
              Material (define o código)
            </label>
            <select id="material" name="material" defaultValue="" className={inputCls}>
              <option value="">Pelo formato (RE, CA, SH, ST)</option>
              <option value="3d">3D (3D01…)</option>
              <option value="react">React (RCT01…)</option>
            </select>
          </div>
        )}
        <div>
          <label className={labelCls} htmlFor="mode">
            Feed ou teste
          </label>
          <select id="mode" name="mode" defaultValue={initial.mode} className={inputCls}>
            <option value="feed">Feed</option>
            <option value="trial">Teste (trial)</option>
          </select>
        </div>
      </div>
      <fieldset>
        <legend className={labelCls}>Plataformas</legend>
        <div className="flex gap-4">
          {[
            ["instagram", "Instagram"],
            ["youtube", "YouTube"],
          ].map(([v, l]) => (
            <label key={v} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="platforms" value={v} defaultChecked={initial.platforms.includes(v)} className="h-5 w-5 accent-accent-500" />
              {l}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-1 gap-3 @sm:grid-cols-2">
        <div className="min-w-0">
          <label className={labelCls} htmlFor="scheduled_at">
            Data/hora ({space?.timezone})
          </label>
          <input id="scheduled_at" name="scheduled_at" type="datetime-local" defaultValue={initial.scheduled_local} className={`${inputCls} min-w-0`} />
        </div>
        <div className="min-w-0">
          <label className={labelCls} htmlFor="stage">
            Etapa
          </label>
          <select id="stage" name="stage" defaultValue={space?.stages.includes(initial.stage) ? initial.stage : space?.stages[0]} key={space?.id} className={inputCls}>
            {space?.stages.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <label className={labelCls} htmlFor="caption">
          Legenda
        </label>
        <textarea id="caption" name="caption" defaultValue={initial.caption} rows={6} className={inputCls} />
      </div>
      <div>
        <label className={labelCls} htmlFor="youtube_title">
          Título no YouTube (opcional)
        </label>
        <input id="youtube_title" name="youtube_title" defaultValue={initial.youtube_title} maxLength={100} className={inputCls} />
      </div>
      <div>
        <label className={labelCls} htmlFor="media">
          Mídias (uma URL por linha, na ordem)
        </label>
        <textarea id="media" name="media" value={media} onChange={(e) => setMedia(e.target.value)} rows={4} className={`${inputCls} font-mono text-xs`} placeholder="https://… ou storage://…" />
        <label className={`${btnGhost} mt-2 block cursor-pointer text-center`}>
          Enviar arquivos para o Storage
          <input type="file" multiple accept="video/*,image/*" className="sr-only" onChange={(e) => upload(e.target.files, "media")} />
        </label>
      </div>
      <div>
        <label className={labelCls} htmlFor="cover_url">
          Capa
        </label>
        <input id="cover_url" name="cover_url" value={cover} onChange={(e) => setCover(e.target.value)} className={`${inputCls} font-mono text-xs`} placeholder="https://… ou storage://…" />
        <label className={`${btnGhost} mt-2 block cursor-pointer text-center`}>
          Enviar capa
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => upload(e.target.files, "cover")} />
        </label>
      </div>
      {uploading && <p className="text-sm text-stone-300">{uploading}</p>}
      <div>
        <label className={labelCls} htmlFor="notes">
          Notas
        </label>
        <textarea id="notes" name="notes" defaultValue={initial.notes} rows={3} className={inputCls} />
      </div>
      <button type="submit" disabled={pending || !!uploading} className={`${btnPrimary} w-full`}>
        {pending ? "Salvando…" : initial.id ? "Salvar" : "Criar peça"}
      </button>
      {state?.error && <p className="text-sm text-red-300">{state.error}</p>}
      {state?.ok && <p className="text-sm text-emerald-300">{state.ok}</p>}
    </form>
  );
}
