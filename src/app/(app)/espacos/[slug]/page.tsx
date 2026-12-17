import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { IntegracaoCard } from "@/components/integracao-card";
import { LogoEspaco } from "@/components/logo-espaco";
import { MarcaForm } from "@/components/marca-form";
import { SpaceForm } from "@/components/space-form";
import { Badge, btnPrimary, ListSkeleton, PageHeader } from "@/components/ui";
import { espacos } from "@/lib/espaco-ativo";
import { espacosComStatus } from "@/lib/espaco-view";
import { createClient } from "@/lib/supabase/server";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ aba?: string }> };
const ABAS = [
  { id: "geral", label: "Geral" },
  { id: "marca", label: "Marca" },
  { id: "integracoes", label: "Integrações" },
  { id: "pronto", label: "Pronto" },
] as const;

export default function EspacoPage(props: Props) {
  return (
    <main>
      <Suspense fallback={<ListSkeleton rows={4} />}>
        <Espaco {...props} />
      </Suspense>
    </main>
  );
}

async function Espaco({ params, searchParams }: Props) {
  const [{ slug }, { aba: abaRaw }] = await Promise.all([params, searchParams]);
  const db = await createClient();
  const { data: space } = await db.from("spaces").select("*").eq("slug", slug).maybeSingle();
  if (!space) notFound();
  const [[v], { logo }] = await Promise.all([espacosComStatus(db, [space]), espacos()]);
  const aba = ABAS.some((a) => a.id === abaRaw) ? abaRaw! : "geral";
  const feito: Record<string, boolean> = {
    geral: true,
    marca: v.passos.find((p) => p.id === "marca")!.ok,
    integracoes: v.passos.filter((p) => p.aba === "integracoes").every((p) => p.ok),
    pronto: v.pronto,
  };

  return (
    <>
      <PageHeader title={space.name} subtitle={<Link href="/espacos" className="underline underline-offset-4">← Espaços</Link>}>
        {v.pronto ? <Badge tone="green">Pronto para produzir</Badge> : <Badge tone="orange">Falta configurar</Badge>}
      </PageHeader>
      <div className="max-w-3xl px-4 py-3">
        <nav aria-label="Configuração do espaço" className="mb-4 grid grid-cols-4 gap-1 rounded-full border border-stone-800 bg-stone-900 p-1">
          {ABAS.map((a, i) => (
            <Link
              key={a.id}
              href={`/espacos/${slug}?aba=${a.id}`}
              aria-current={aba === a.id ? "page" : undefined}
              className={`flex min-h-10 min-w-0 items-center justify-center gap-1 rounded-full px-1 text-[13px] font-semibold sm:text-sm ${aba === a.id ? "bg-accent-500/20 text-white" : "text-stone-400"}`}
            >
              <span className="truncate">
                <span className="hidden sm:inline">{i + 1}. </span>
                {a.label}
              </span>
              {feito[a.id] && <span className="text-emerald-400" aria-label="feito">✓</span>}
            </Link>
          ))}
        </nav>

        {aba === "geral" && (
          <div className="glass space-y-5 p-4">
            <LogoEspaco spaceId={space.id} slug={space.slug} name={space.name} logo={logo(space.id)} />
            <SpaceForm
              initial={{
                id: space.id,
                name: space.name,
                timezone: space.timezone,
                stages: space.stages,
                criteria: space.review_criteria ?? "",
                minScore: Number(space.review_min_score),
                maxRounds: space.review_max_rounds,
                reviewEnabled: space.review_enabled,
                scriptApproval: space.require_script_approval,
              }}
            />
          </div>
        )}

        {aba === "marca" && (
          <div className="glass p-4">
            <MarcaForm spaceId={space.id} marca={v.marca} />
            <Link href={`/espacos/${slug}?aba=integracoes`} className="mt-4 block text-sm text-accent-300 underline underline-offset-4">
              Próximo: Integrações →
            </Link>
          </div>
        )}

        {aba === "integracoes" && (
          <div className="space-y-3">
            <p className="text-sm text-stone-400">As chaves ficam guardadas no cofre do Supabase (Vault). Aqui só aparecem os 4 últimos caracteres. A IA continua sendo o Hermes: não há chave de IA aqui.</p>
            {v.integracoes.map((i) => (
              <IntegracaoCard key={i.provider} spaceId={space.id} v={i} ig={space.zernio_instagram_account_id ?? ""} yt={space.zernio_youtube_account_id ?? ""} />
            ))}
            <Link href={`/espacos/${slug}?aba=pronto`} className="block text-sm text-accent-300 underline underline-offset-4">
              Próximo: Pronto para produzir →
            </Link>
          </div>
        )}

        {aba === "pronto" && (
          <div className="glass space-y-3 p-4">
            <h2 className="font-semibold">{v.pronto ? "Pronto para produzir ✓" : "O que falta para produzir"}</h2>
            <ul className="space-y-2">
              {v.passos.map((p) => (
                <li key={p.id} className="flex items-start gap-3 text-sm">
                  <span className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-xs ${p.ok ? "bg-emerald-500/20 text-emerald-300" : "bg-amber-500/20 text-amber-300"}`} aria-hidden>
                    {p.ok ? "✓" : "!"}
                  </span>
                  <span className="min-w-0">
                    <span className={p.ok ? "text-stone-200" : "font-semibold"}>{p.label}</span>
                    {!p.ok && (
                      <>
                        <br />
                        <Link href={`/espacos/${slug}?aba=${p.aba}`} className="text-stone-400 underline underline-offset-4">
                          {p.dica}
                        </Link>
                      </>
                    )}
                  </span>
                </li>
              ))}
            </ul>
            {!v.zernioPronto && <p className="rounded-2xl bg-amber-500/10 p-3 text-sm text-amber-200">Sem Zernio conectado, Aprovar e Agendar ficam desabilitados nas peças deste espaço.</p>}
            {v.pronto && (
              <Link href="/pedidos/novo" className={`${btnPrimary} w-full`}>
                Fazer o primeiro pedido
              </Link>
            )}
          </div>
        )}
      </div>
    </>
  );
}
