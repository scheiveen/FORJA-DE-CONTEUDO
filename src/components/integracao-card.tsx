"use client";

import { useActionState, useState, useTransition } from "react";
import { buscarContasZernio, removerIntegracao, salvarIntegracao, testarIntegracao, type Resultado } from "@/app/(app)/espacos/actions";
import { PROVIDER_INFO, type ContaZernio, type Provider } from "@/lib/integracoes";
import { Badge, btnGhost, btnPrimary, inputCls, labelCls } from "./ui";

export type IntegracaoView = {
  provider: Provider;
  conectada: boolean; // tem chave própria no Vault
  servidor: boolean; // sem chave própria, usa ZERNIO_API_KEY (espaço antigo)
  status: string | null; // pendente | conectado | erro
  mascara: string;
  meta: Record<string, string>;
  testadoEm: string | null;
  erro: string | null;
};

const fmt = (iso: string) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

function Status({ v }: { v: IntegracaoView }) {
  if (!v.conectada) return v.servidor ? <Badge tone="sky">Chave do servidor</Badge> : <Badge>Não conectado</Badge>;
  if (v.status === "conectado") return <Badge tone="green">Conectado</Badge>;
  if (v.status === "erro") return <Badge tone="red">Erro</Badge>;
  return <Badge tone="orange">Não testado</Badge>;
}

/** Um provedor: status, Testar conexão, Trocar e Remover (com confirmação). O segredo nunca chega aqui: só "•••• 1234". */
export function IntegracaoCard({ spaceId, v, ig, yt }: { spaceId: string; v: IntegracaoView; ig?: string; yt?: string }) {
  const info = PROVIDER_INFO[v.provider];
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<Resultado | null>(null);
  const [editando, setEditando] = useState(!v.conectada && !v.servidor);
  const [confirmar, setConfirmar] = useState<"remover" | "trocar" | null>(null);
  const [chave, setChave] = useState("");
  const [, action, saving] = useActionState<Resultado | null, FormData>(async (prev, fd) => {
    const r = await salvarIntegracao(prev, fd);
    setMsg(r);
    setConfirmar(null);
    if (r.ok) {
      setEditando(false);
      setChave("");
    }
    return r;
  }, null);
  const [contas, setContas] = useState<ContaZernio[] | null>(null);
  const trocando = v.conectada && !!chave;

  const testar = () => start(async () => setMsg(await testarIntegracao(spaceId, v.provider)));
  const remover = () =>
    start(async () => {
      setMsg(await removerIntegracao(spaceId, v.provider));
      setConfirmar(null);
    });
  const buscar = () =>
    start(async () => {
      const r = await buscarContasZernio(spaceId, chave);
      if (r.ok) {
        setContas(r.contas);
        setMsg({ ok: true, message: `${r.contas.length} conta(s) encontrada(s).` });
      } else setMsg({ ok: false, message: r.message });
    });

  const contaSelect = (name: "ig" | "yt", plat: string, label: string, value?: string) => {
    const opts = (contas ?? []).filter((c) => c.platform === plat);
    return (
      <div className="min-w-0">
        <label className={labelCls} htmlFor={`${name}-${spaceId}`}>
          {label}
        </label>
        {contas ? (
          <select id={`${name}-${spaceId}`} name={name} defaultValue={value ?? ""} className={inputCls}>
            <option value="">Nenhuma</option>
            {value && !opts.some((o) => o.id === value) && <option value={value}>{value} (atual)</option>}
            {opts.map((o) => (
              <option key={o.id} value={o.id}>
                {o.nome || o.id}
              </option>
            ))}
          </select>
        ) : (
          <input id={`${name}-${spaceId}`} name={name} defaultValue={value ?? ""} placeholder="accountId" className={`${inputCls} font-mono text-xs`} />
        )}
      </div>
    );
  };

  return (
    <section className="glass space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-semibold">
            {info.label}
            {info.opcional && <span className="ml-1.5 text-xs font-normal text-stone-500">opcional</span>}
          </h3>
          <p className="text-xs text-stone-400">{info.para}</p>
        </div>
        <Status v={v} />
      </div>

      {(v.conectada || v.servidor) && (
        <p className="break-words text-sm text-stone-300">
          {v.conectada ? <span className="font-mono">{v.mascara}</span> : "Usando a ZERNIO_API_KEY do servidor (espaço antigo)."}
          {v.meta.voice_id && <span className="ml-2 text-stone-400">voice_id {v.meta.voice_id}</span>}
          {v.testadoEm && <span className="ml-2 text-xs text-stone-500">testado {fmt(v.testadoEm)}</span>}
        </p>
      )}
      {v.status === "erro" && v.erro && <p className="break-words text-sm text-red-300">{v.erro}</p>}

      {(v.conectada || v.servidor) && !editando && (
        <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-3">
          {info.testa && (
            <button type="button" className={btnGhost} onClick={testar} disabled={pending}>
              {pending ? "Testando…" : "Testar conexão"}
            </button>
          )}
          <button type="button" className={btnGhost} onClick={() => setEditando(true)} disabled={pending}>
            {v.conectada ? "Trocar" : "Chave própria e contas"}
          </button>
          {v.conectada &&
            (confirmar === "remover" ? (
              <button type="button" className={`${btnGhost} border-red-500/60 text-red-300`} onClick={remover} disabled={pending}>
                Confirmar remoção
              </button>
            ) : (
              <button type="button" className={`${btnGhost} text-red-300`} onClick={() => setConfirmar("remover")} disabled={pending}>
                Remover
              </button>
            ))}
        </div>
      )}
      {confirmar === "remover" && <p className="text-sm text-amber-300">A chave será apagada do Vault. {v.provider === "zernio" ? "Sem ela este espaço para de publicar." : ""}</p>}

      {editando && (
        <form
          action={action}
          className="space-y-3"
          onSubmit={(e) => {
            // trocar a chave pede confirmação: um toque mostra o aviso, o segundo confirma
            if (trocando && confirmar !== "trocar") {
              e.preventDefault();
              setConfirmar("trocar");
            }
          }}
        >
          <input type="hidden" name="space_id" value={spaceId} />
          <input type="hidden" name="provider" value={v.provider} />
          <div>
            <label className={labelCls} htmlFor={`k-${v.provider}-${spaceId}`}>
              {v.conectada ? "Nova chave (vazio = manter a atual)" : "Chave da API"}
            </label>
            <input
              id={`k-${v.provider}-${spaceId}`}
              name="segredo"
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={chave}
              onChange={(e) => {
                setChave(e.target.value);
                setConfirmar(null);
              }}
              className={`${inputCls} font-mono text-sm`}
            />
          </div>
          {info.campos.map((c) => (
            <div key={c.key}>
              <label className={labelCls} htmlFor={`${c.key}-${spaceId}`}>
                {c.label}
              </label>
              <input id={`${c.key}-${spaceId}`} name={c.key} defaultValue={v.meta[c.key] ?? ""} className={`${inputCls} font-mono text-sm`} />
            </div>
          ))}
          {v.provider === "zernio" && (
            <>
              <button type="button" className={`${btnGhost} w-full`} onClick={buscar} disabled={pending}>
                {pending ? "Buscando…" : "Buscar contas"}
              </button>
              <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
                {contaSelect("ig", "instagram", "Instagram", ig)}
                {contaSelect("yt", "youtube", "YouTube", yt)}
              </div>
            </>
          )}
          {confirmar === "trocar" && <p className="text-sm text-amber-300">A chave atual será substituída. Toque de novo para confirmar.</p>}
          <div className="grid grid-cols-2 gap-2">
            {(v.conectada || v.servidor) && (
              <button
                type="button"
                className={btnGhost}
                onClick={() => {
                  setEditando(false);
                  setConfirmar(null);
                  setChave("");
                }}
                disabled={saving}
              >
                Cancelar
              </button>
            )}
            <button type="submit" disabled={saving || (!v.conectada && !v.servidor && !chave)} className={`${btnPrimary} ${v.conectada || v.servidor ? "" : "col-span-2"}`}>
              {saving ? "Salvando…" : confirmar === "trocar" ? "Confirmar troca" : v.conectada ? (chave ? "Trocar chave" : "Salvar") : v.servidor && !chave ? "Salvar contas" : "Salvar e testar"}
            </button>
          </div>
        </form>
      )}

      {msg && (
        <p role="status" className={`break-words text-sm ${msg.ok ? "text-emerald-300" : "text-red-300"}`}>
          {msg.message}
        </p>
      )}
    </section>
  );
}
