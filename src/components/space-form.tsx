"use client";

import { useActionState } from "react";
import { saveSpace, type FormState } from "@/app/(app)/actions";
import { btnPrimary, inputCls, labelCls } from "./ui";

export type SpaceFormValues = { id?: string; name: string; timezone: string; stages: string[]; ig: string; yt: string; criteria: string; minScore: number; maxRounds: number; reviewEnabled: boolean; scriptApproval: boolean };

export function SpaceForm({ initial }: { initial: SpaceFormValues }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveSpace, null);
  const p = initial.id ?? "novo";
  return (
    <form action={action} className="space-y-3">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <div>
        <label className={labelCls} htmlFor={`name-${p}`}>
          Nome
        </label>
        <input id={`name-${p}`} name="name" defaultValue={initial.name} required className={inputCls} />
      </div>
      <div>
        <label className={labelCls} htmlFor={`tz-${p}`}>
          Fuso horário
        </label>
        <input id={`tz-${p}`} name="timezone" defaultValue={initial.timezone} className={inputCls} placeholder="America/Sao_Paulo" />
      </div>
      <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
        <div className="min-w-0">
          <label className={labelCls} htmlFor={`ig-${p}`}>
            Zernio IG accountId
          </label>
          <input id={`ig-${p}`} name="ig" defaultValue={initial.ig} className={`${inputCls} font-mono text-xs`} />
        </div>
        <div className="min-w-0">
          <label className={labelCls} htmlFor={`yt-${p}`}>
            Zernio YT accountId
          </label>
          <input id={`yt-${p}`} name="yt" defaultValue={initial.yt} className={`${inputCls} font-mono text-xs`} />
        </div>
      </div>
      <div>
        <label className={labelCls} htmlFor={`stages-${p}`}>
          Etapas (uma por linha, na ordem)
        </label>
        <textarea id={`stages-${p}`} name="stages" defaultValue={initial.stages.join("\n")} rows={7} className={inputCls} />
      </div>
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input type="checkbox" name="require_script_approval" defaultChecked={initial.scriptApproval} className="size-5 shrink-0 accent-accent-500" />
        Exigir aprovação de roteiro (peça com plano espera você antes do render)
      </label>
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input type="checkbox" name="review_enabled" defaultChecked={initial.reviewEnabled} className="size-5 accent-accent-500" />
        Revisor ligado (peça em Revisão espera o parecer do Hermes)
      </label>
      <div>
        <label className={labelCls} htmlFor={`crit-${p}`}>
          Critérios do revisor (um por linha)
        </label>
        <textarea id={`crit-${p}`} name="review_criteria" defaultValue={initial.criteria} rows={9} className={inputCls} placeholder="Vazio usa os critérios padrão" />
      </div>
      <div>
        <label className={labelCls} htmlFor={`min-${p}`}>
          Nota mínima para seguir à aprovação (0 a 10)
        </label>
        <input id={`min-${p}`} name="review_min_score" type="number" min={0} max={10} step={0.5} defaultValue={initial.minScore} className={inputCls} />
      </div>
      <div>
        <label className={labelCls} htmlFor={`rounds-${p}`}>
          Rodadas do revisor antes de ir para você (1 a 10)
        </label>
        <input id={`rounds-${p}`} name="review_max_rounds" type="number" min={1} max={10} step={1} defaultValue={initial.maxRounds} className={inputCls} />
      </div>
      <button type="submit" disabled={pending} className={`${btnPrimary} w-full`}>
        {pending ? "Salvando…" : initial.id ? "Salvar espaço" : "Criar espaço"}
      </button>
      {state?.error && <p className="text-sm text-red-300">{state.error}</p>}
      {state?.ok && <p className="text-sm text-emerald-300">{state.ok}</p>}
    </form>
  );
}
