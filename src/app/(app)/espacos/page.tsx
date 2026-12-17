import Link from "next/link";
import { Suspense } from "react";
import { SpaceForm } from "@/components/space-form";
import { DEFAULT_CRITERIA, DEFAULT_MAX_ROUNDS } from "@/lib/revisor";
import { Badge, ListSkeleton, PageHeader } from "@/components/ui";
import { EspacoAvatar } from "@/components/logo-espaco";
import { espacos } from "@/lib/espaco-ativo";
import { espacosComStatus } from "@/lib/espaco-view";
import { DEFAULT_STAGES } from "@/lib/pieces";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "../actions";

export default function EspacosPage() {
  return (
    <main>
      <PageHeader title="Espaços" subtitle="Um espaço por cliente: marca, integrações, etapas e regras.">
        <form action={signOut}>
          <button className="text-sm text-stone-400 underline underline-offset-4">Sair</button>
        </form>
      </PageHeader>
      <Suspense fallback={<ListSkeleton rows={2} />}>
        <Espacos />
      </Suspense>
    </main>
  );
}

async function Espacos() {
  const db = await createClient();
  const { todos, logo } = await espacos();
  const lista = await espacosComStatus(db, todos);
  return (
    <div className="max-w-3xl space-y-3 px-4 py-4">
      {lista.map(({ space: s, pronto, passos }) => {
        const falta = passos.filter((p) => !p.ok);
        return (
          <Link key={s.id} href={`/espacos/${s.slug}${pronto ? "" : `?aba=${falta[0]?.aba ?? "geral"}`}`} className="glass flex items-center justify-between gap-3 p-4">
            <EspacoAvatar name={s.name} logo={logo(s.id)} size={40} />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{s.name}</span>
              <span className="block truncate text-xs text-stone-400">
                {s.timezone} · IG {s.zernio_instagram_account_id ? "✓" : "—"} · YT {s.zernio_youtube_account_id ? "✓" : "—"}
                {!pronto && ` · falta: ${falta.map((p) => p.label.split(":")[0].toLowerCase()).join(", ")}`}
              </span>
            </span>
            {pronto ? <Badge tone="green">Pronto</Badge> : <Badge tone="orange">Configurar</Badge>}
          </Link>
        );
      })}
      <details className="rounded-2xl border border-dashed border-stone-700 p-3">
        <summary className="cursor-pointer select-none font-semibold text-accent-300">+ Novo espaço (cliente)</summary>
        <p className="mt-2 text-sm text-stone-400">Depois de criar: Marca → Integrações → Pronto para produzir.</p>
        <div className="mt-3">
          <SpaceForm initial={{ name: "", timezone: "America/Sao_Paulo", stages: DEFAULT_STAGES, criteria: DEFAULT_CRITERIA, minScore: 8, maxRounds: DEFAULT_MAX_ROUNDS, reviewEnabled: true, scriptApproval: true }} />
        </div>
      </details>
    </div>
  );
}
