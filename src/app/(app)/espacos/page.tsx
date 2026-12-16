import { Suspense } from "react";
import { SpaceForm } from "@/components/space-form";
import { DEFAULT_CRITERIA, DEFAULT_MAX_ROUNDS } from "@/lib/revisor";
import { ListSkeleton, PageHeader } from "@/components/ui";
import { getSpaces } from "@/lib/data";
import { DEFAULT_STAGES } from "@/lib/pieces";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "../actions";

export default function EspacosPage() {
  return (
    <main>
      <PageHeader title="Espaços" subtitle="Cada espaço tem suas contas, suas etapas e suas regras.">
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
  const spaces = await getSpaces(db);
  return (
    <div className="max-w-3xl space-y-4 px-4 py-4">
      {spaces.map((s) => (
        <details key={s.id} className="glass p-3">
          <summary className="cursor-pointer select-none">
            <span className="font-semibold">{s.name}</span>
            <span className="ml-2 text-xs text-stone-400">
              {s.timezone} · {s.stages.length} etapas · IG {s.zernio_instagram_account_id ? "✓" : "—"} · YT {s.zernio_youtube_account_id ? "✓" : "—"}
            </span>
          </summary>
          <div className="mt-3">
            <SpaceForm
              initial={{
                id: s.id,
                name: s.name,
                timezone: s.timezone,
                stages: s.stages,
                ig: s.zernio_instagram_account_id ?? "",
                yt: s.zernio_youtube_account_id ?? "",
                criteria: s.review_criteria ?? "",
                minScore: Number(s.review_min_score),
                maxRounds: s.review_max_rounds,
                reviewEnabled: s.review_enabled,
                scriptApproval: s.require_script_approval,
              }}
            />
          </div>
        </details>
      ))}
      <details className="rounded-2xl border border-dashed border-stone-700 p-3">
        <summary className="cursor-pointer select-none font-semibold text-accent-300">+ Novo espaço</summary>
        <div className="mt-3">
          <SpaceForm initial={{ name: "", timezone: "America/Sao_Paulo", stages: DEFAULT_STAGES, ig: "", yt: "", criteria: DEFAULT_CRITERIA, minScore: 8, maxRounds: DEFAULT_MAX_ROUNDS, reviewEnabled: true, scriptApproval: true }} />
        </div>
      </details>
    </div>
  );
}
