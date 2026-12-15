"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { approveScript, requestScriptChange, saveScriptText } from "@/app/(app)/actions";
import { checklistResumo, type Plano, type PlanoStatus } from "@/lib/plano";
import { appendText, MicButton } from "./mic";
import { btnGhost, btnPrimary, Codigo, inputCls, labelCls } from "./ui";

const sub = "text-[11px] font-semibold uppercase tracking-[0.08em] text-stone-400";

/**
 * Plano da peça antes do render: gancho, legenda, roteiro, storyboard, referências e checklist.
 * pendente: Aprovar roteiro (vai para Produção), Mudar (volta como ajuste de roteiro) e edição de gancho/legenda.
 * `head` = título com link (tela Hoje); `open` = roteiro e storyboard já abertos (detalhe da peça).
 */
export function PlanoCard({ pieceId, plano, status, note, head, open = false }: { pieceId: string; plano: Plano; status: PlanoStatus | null; note?: string | null; head?: { codigo: string; title: string }; open?: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [mode, setMode] = useState<"view" | "change" | "edit">("view");
  const [text, setText] = useState("");
  const [gancho, setGancho] = useState(plano.gancho);
  const [legenda, setLegenda] = useState(plano.legenda);

  const run = (fn: () => Promise<{ ok: boolean; message: string }>, done?: () => void) =>
    start(async () => {
      const r = await fn();
      setMsg({ ok: r.ok, text: r.message });
      if (r.ok) {
        setMode("view");
        done?.();
      }
    });

  const meta = [plano.formato, plano.duracao, plano.storyboard.length ? `${plano.storyboard.length} cena${plano.storyboard.length === 1 ? "" : "s"}` : null, checklistResumo(plano.checklist)].filter(Boolean).join(" · ");
  const failed = plano.checklist.filter((r) => !r.ok).length;

  return (
    <article className="glass flex min-w-0 flex-col gap-3 p-3" data-plano={pieceId}>
      <header className="min-w-0">
        {head ? (
          <Link href={`/pecas/${pieceId}`} className="line-clamp-2 break-words text-[15px] font-semibold leading-snug">
            <Codigo c={head.codigo} />
            {head.title}
          </Link>
        ) : (
          <h2 className="text-[15px] font-semibold">Plano</h2>
        )}
        {meta && <p className={`mt-1 text-xs ${failed ? "text-[#FFD33F]" : "text-stone-400"}`}>{meta}</p>}
      </header>

      {status === "ajuste" && (
        <p className="break-words rounded-xl bg-accent-500/15 px-3 py-2 text-sm text-[#9DB7FF]">
          Você pediu mudança{note ? `: ${note}` : "."} <span className="text-stone-400">O Hermes está refazendo.</span>
        </p>
      )}
      {status === "aprovado" && <p className="rounded-xl bg-[#22C55E]/12 px-3 py-2 text-sm font-semibold text-[#4ADE80]">Roteiro aprovado. O Hermes pode renderizar.</p>}

      {mode === "edit" ? (
        <div className="space-y-2">
          <label className="block">
            <span className={labelCls}>Gancho</span>
            <textarea value={gancho} onChange={(e) => setGancho(e.target.value)} rows={2} className={inputCls} />
          </label>
          <label className="block">
            <span className={labelCls}>Legenda</span>
            <textarea value={legenda} onChange={(e) => setLegenda(e.target.value)} rows={5} className={inputCls} />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              className={btnGhost}
              disabled={pending}
              onClick={() => {
                setGancho(plano.gancho);
                setLegenda(plano.legenda);
                setMode("view");
              }}
            >
              Cancelar
            </button>
            <button type="button" className={btnPrimary} disabled={pending} onClick={() => run(() => saveScriptText(pieceId, gancho, legenda))}>
              {pending ? "Salvando…" : "Salvar texto"}
            </button>
          </div>
        </div>
      ) : (
        <>
          {plano.gancho && (
            <section>
              <h3 className={sub}>Gancho</h3>
              <p className="mt-0.5 break-words text-base font-semibold leading-snug">{plano.gancho}</p>
            </section>
          )}
          {plano.legenda && (
            <section>
              <h3 className={sub}>Legenda</h3>
              <p className={`mt-0.5 break-words text-sm leading-snug text-stone-300 ${open ? "whitespace-pre-line" : "line-clamp-3"}`}>{plano.legenda}</p>
            </section>
          )}
        </>
      )}

      {plano.roteiro && (
        <details open={open} className="rounded-xl bg-white/5 px-3 py-2">
          <summary className={`${sub} cursor-pointer py-1`}>Roteiro / narração</summary>
          <p className="mt-1 whitespace-pre-line break-words text-sm leading-relaxed text-stone-200">{plano.roteiro}</p>
        </details>
      )}

      {plano.storyboard.length > 0 && (
        <details open={open} className="rounded-xl bg-white/5 px-3 py-2">
          <summary className={`${sub} cursor-pointer py-1`}>Storyboard · {plano.storyboard.length} cenas</summary>
          <ol className="mt-1 divide-y divide-white/5">
            {plano.storyboard.map((c) => (
              <li key={c.n} className="flex min-w-0 gap-3 py-2">
                <span className="tabular w-5 shrink-0 pt-0.5 text-right text-xs text-stone-500">{c.n}</span>
                {c.imagem && (
                  <a href={c.imagem} target="_blank" rel="noreferrer" className="block size-16 shrink-0 overflow-hidden rounded-lg bg-black ring-1 ring-white/10">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={c.imagem} alt={`Referência da cena ${c.n}`} loading="lazy" className="h-full w-full object-cover" />
                  </a>
                )}
                <div className="min-w-0 flex-1">
                  {c.texto_na_tela && <p className="break-words text-sm font-semibold leading-snug">{c.texto_na_tela}</p>}
                  {c.observacao && <p className="mt-0.5 break-words text-xs leading-snug text-stone-400">{c.observacao}</p>}
                </div>
              </li>
            ))}
          </ol>
        </details>
      )}

      {plano.referencias.length > 0 && (
        <section>
          <h3 className={sub}>Referência visual</h3>
          <div className="mt-1 grid grid-cols-4 gap-2">
            {plano.referencias.map((u, i) => (
              <a key={u} href={u} target="_blank" rel="noreferrer" className="block aspect-square overflow-hidden rounded-lg bg-black ring-1 ring-white/10">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={u} alt={`Referência ${i + 1}`} loading="lazy" className="h-full w-full object-cover" />
              </a>
            ))}
          </div>
        </section>
      )}

      {plano.checklist.length > 0 && (
        <section>
          <h3 className={sub}>Regras</h3>
          <ul className="mt-1 space-y-1">
            {plano.checklist.map((r) => (
              <li key={r.regra} className="flex min-w-0 gap-2 text-sm">
                <span aria-hidden className={`w-4 shrink-0 font-bold ${r.ok ? "text-[#4ADE80]" : "text-[#FF8A8A]"}`}>
                  {r.ok ? "✓" : "✕"}
                </span>
                <span className={`min-w-0 break-words ${r.ok ? "text-stone-300" : "font-semibold text-[#FF8A8A]"}`}>
                  <span className="sr-only">{r.ok ? "Ok: " : "Falhou: "}</span>
                  {r.regra}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {status === "pendente" && mode !== "edit" && (
        <div className="mt-auto space-y-2 pt-1">
          {mode === "change" ? (
            <>
              <div className="flex items-start gap-2">
                <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder="O que mudar no roteiro? Fundo, imagens, tom, texto…" aria-label="O que mudar no roteiro" className={inputCls} autoFocus />
                <MicButton onText={(t) => setText((v) => appendText(v, t))} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" className={btnGhost} onClick={() => setMode("view")} disabled={pending}>
                  Cancelar
                </button>
                <button type="button" className={btnPrimary} disabled={pending || !text.trim()} onClick={() => run(() => requestScriptChange(pieceId, text), () => setText(""))}>
                  {pending ? "Enviando…" : "Enviar mudança"}
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" className={`${btnGhost} min-h-14 text-base lg:min-h-12`} onClick={() => setMode("change")} disabled={pending}>
                  Mudar
                </button>
                <button type="button" className={`${btnPrimary} min-h-14 text-base lg:min-h-12`} onClick={() => run(() => approveScript(pieceId))} disabled={pending}>
                  {pending ? "Aprovando…" : "Aprovar roteiro"}
                </button>
              </div>
              <button type="button" className="flex min-h-11 w-full items-center justify-center text-sm font-medium text-accent-300" onClick={() => setMode("edit")} disabled={pending}>
                Editar gancho e legenda
              </button>
            </>
          )}
        </div>
      )}
      {msg && (
        <p role="status" className={`break-words text-sm ${msg.ok ? "text-emerald-300" : "text-red-300"}`}>
          {msg.text}
        </p>
      )}
    </article>
  );
}
