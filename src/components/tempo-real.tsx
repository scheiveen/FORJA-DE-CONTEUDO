"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { novosEventos, type Evento } from "@/lib/novidades";

const KEY = "forja:vistos";
const supported = () => typeof window !== "undefined" && "Notification" in window;

async function notify(e: Evento) {
  const opts = { body: e.corpo, tag: e.id, data: { url: e.url } };
  const reg = await navigator.serviceWorker?.getRegistration();
  if (reg) return reg.showNotification(e.titulo, opts);
  const n = new Notification(e.titulo, opts); // sem service worker (desktop antigo)
  n.onclick = () => {
    window.focus();
    location.href = e.url;
  };
}

/** Atualiza a tela a cada 10 s (aba visível) e notifica no aparelho o que chegou com a aba em segundo plano. */
export function TempoReal() {
  const router = useRouter();
  useEffect(() => {
    navigator.serviceWorker?.register("/sw.js").catch(() => {});
    let versao: string | null = null;
    let tick = 0;
    let busy = false;

    async function poll(force = false) {
      const hidden = document.visibilityState === "hidden";
      tick++;
      if (busy || (hidden && !force && tick % 3)) return; // em segundo plano: a cada 30 s
      busy = true;
      try {
        const r = await fetch("/api/painel/novidades", { cache: "no-store" });
        if (!r.ok) return;
        const d: { versao: string; eventos: Evento[] } = await r.json();
        const raw = localStorage.getItem(KEY);
        const vistos = raw ? new Set<string>(JSON.parse(raw)) : null;
        const novos = novosEventos(d.eventos, vistos);
        if (hidden && supported() && Notification.permission === "granted") {
          if (novos.length > 3) notify({ id: "varios", titulo: "FORJA", corpo: `${novos.length} novidades: aprovação, pedidos, alertas e Hermes`, url: "/" });
          else novos.forEach(notify);
        }
        localStorage.setItem(KEY, JSON.stringify(d.eventos.map((e) => e.id)));
        if (versao !== null && d.versao !== versao && !hidden) router.refresh();
        if (!hidden) versao = d.versao; // escondida: guarda a versão antiga para atualizar ao voltar
      } catch {
        // sem rede: tenta de novo no próximo ciclo
      } finally {
        busy = false;
      }
    }

    poll(true);
    const id = setInterval(poll, 10_000);
    const onVisible = () => document.visibilityState === "visible" && poll(true);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [router]);
  return null;
}

/** Botão para o navegador liberar notificações (precisa de um toque do usuário). */
export function NotificacoesBotao({ className = "", compact = false }: { className?: string; compact?: boolean }) {
  const atual = useSyncExternalStore(
    () => () => {},
    () => (supported() ? Notification.permission : "sem"),
    () => null,
  );
  const [pedida, setPerm] = useState<NotificationPermission | null>(null);
  const perm = pedida ?? atual;
  if (perm === null) return null;
  if (compact) {
    const on = perm === "granted";
    const dica = perm === "sem" ? "No iPhone, adicione a FORJA à Tela de Início" : perm === "denied" ? "Bloqueado no navegador: libere nas configurações do site" : on ? "Ativos" : "Toque para ativar";
    return (
      <div className={`flex items-center gap-2.5 text-[13px] text-stone-400 ${className}`} title={dica}>
        <span id="avisos-nav" className="flex-1">
          Avisos no navegador
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-labelledby="avisos-nav"
          aria-describedby="avisos-dica"
          disabled={perm !== "default"}
          onClick={() => Notification.requestPermission().then(setPerm)}
          className={`flex h-6 w-10 rounded-full p-[3px] ${on ? "justify-end bg-gradient-to-b from-accent-500 to-accent-600" : "justify-start bg-white/[0.18]"} disabled:cursor-default`}
        >
          <span className="size-[18px] rounded-full bg-white" />
        </button>
        <span id="avisos-dica" className="sr-only">
          {dica}
        </span>
      </div>
    );
  }
  if (perm === "sem") return <p className={`text-xs text-stone-500 ${className}`}>Notificações: no iPhone, adicione a FORJA à Tela de Início (Compartilhar → Adicionar à Tela de Início).</p>;
  if (perm === "granted") return <p className={`text-xs text-stone-400 ${className}`}>🔔 Notificações ativas</p>;
  if (perm === "denied") return <p className={`text-xs text-stone-500 ${className}`}>Notificações bloqueadas no navegador (libere nas configurações do site).</p>;
  return (
    <button
      type="button"
      onClick={() => Notification.requestPermission().then(setPerm)}
      className={`flex min-h-11 items-center gap-2 rounded-full border border-accent-500/40 bg-accent-500/15 px-4 text-sm font-semibold text-accent-200 ${className}`}
    >
      🔔 Ativar notificações
    </button>
  );
}
