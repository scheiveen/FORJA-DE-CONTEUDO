"use client";

import { useActionState, useState } from "react";
import { salvarMarca, type Resultado } from "@/app/(app)/espacos/actions";
import { casesParaTexto, type Marca } from "@/lib/integracoes";
import { btnPrimary, inputCls, labelCls } from "./ui";

/** Regras da marca que o Hermes lê em GET /api/hermes/spaces/<espaço>. Listas: uma por linha. */
export function MarcaForm({ spaceId, marca }: { spaceId: string; marca: Marca }) {
  const [state, action, pending] = useActionState<Resultado | null, FormData>(salvarMarca, null);
  const [cores, setCores] = useState(marca.cores.join(", "));
  const swatches = cores.split(/[\s,]+/).filter((c) => /^#?(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(c));
  const campo = (name: keyof Marca, label: string, value: string, rows = 3, placeholder = "") => (
    <div>
      <label className={labelCls} htmlFor={`m-${name}`}>
        {label}
      </label>
      <textarea id={`m-${name}`} name={name} defaultValue={value} rows={rows} placeholder={placeholder} className={inputCls} />
    </div>
  );
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="space_id" value={spaceId} />
      {campo("tom_de_voz", "Tom de voz", marca.tom_de_voz, 3, "Ex.: direto, sem jargão, frases curtas.")}
      {campo("publico", "Público", marca.publico, 2, "Quem assiste e o que quer.")}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="min-w-0">
          <label className={labelCls} htmlFor="m-perfil">
            @ do perfil
          </label>
          <input id="m-perfil" name="perfil" defaultValue={marca.perfil} placeholder="@perfil" className={inputCls} />
        </div>
        <div className="min-w-0">
          <label className={labelCls} htmlFor="m-cores">
            Cores (hex)
          </label>
          <input id="m-cores" name="cores" value={cores} onChange={(e) => setCores(e.target.value)} placeholder="#0B0B0C, #2E6BFF" className={`${inputCls} font-mono text-sm`} />
          {swatches.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5" aria-hidden>
              {swatches.map((c) => (
                <span key={c} className="size-6 rounded-full border border-white/20" style={{ background: c.startsWith("#") ? c : `#${c}` }} />
              ))}
            </div>
          )}
        </div>
      </div>
      <div>
        <label className={labelCls} htmlFor="m-fontes">
          Fontes
        </label>
        <input id="m-fontes" name="fontes" defaultValue={marca.fontes} placeholder="Títulos: Inter Bold · Legendas: Inter" className={inputCls} />
      </div>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {campo("palavras_proibidas", "Palavras proibidas (uma por linha)", marca.palavras_proibidas.join("\n"), 5)}
        {campo("temas_vetados", "Temas vetados (um por linha)", marca.temas_vetados.join("\n"), 5)}
      </div>
      {campo("cta_padrao", "CTA padrão", marca.cta_padrao, 2, "Ex.: pergunta para o público comentar.")}
      {campo("cases", "Cases permitidos (um por linha: texto | link)", casesParaTexto(marca.cases), 4, "Loja X dobrou as vendas | https://…")}
      {campo("narracao", "Voz e estilo de narração", marca.narracao, 2, "Ex.: voz masculina, ritmo rápido, sem sotaque carregado.")}
      {campo("notas", "Outras regras (texto livre)", marca.notas, 4)}
      <button type="submit" disabled={pending} className={`${btnPrimary} w-full lg:w-auto`}>
        {pending ? "Salvando…" : "Salvar marca"}
      </button>
      {state && (
        <p role="status" className={`text-sm ${state.ok ? "text-emerald-300" : "text-red-300"}`}>
          {state.message}
        </p>
      )}
    </form>
  );
}
