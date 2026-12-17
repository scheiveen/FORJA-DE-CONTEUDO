import { Suspense } from "react";
import { FiltroSelect } from "@/components/filtro-select";
import { ResultsView, type ResultRow } from "@/components/results-view";
import { ListSkeleton, Chip, PageHeader } from "@/components/ui";
import { makeSigner } from "@/lib/data";
import { isStorageRef, parseMedia, storagePath } from "@/lib/media";
import { latestReadings, leituraLabel, parseOrigem, parsePeriod, PERIODS, summarize, videoKeysOf } from "@/lib/resultados";
import { createClient } from "@/lib/supabase/server";
import { ativoId, spacesAtivos } from "@/lib/espaco-ativo";

type SP = Promise<Record<string, string | string[] | undefined>>;

export default function ResultadosPage({ searchParams }: { searchParams: SP }) {
  return (
    <main>
      <PageHeader title="Resultados" subtitle="Instagram e YouTube, na leitura mais recente de cada post." />
      <Suspense fallback={<ListSkeleton rows={5} />}>
        <Resultados searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Resultados({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const days = parsePeriod(sp.dias);
  const espaco = typeof sp.espaco === "string" ? sp.espaco : null;
  const origem = parseOrigem(sp.origem);
  const db = await createClient();
  const sid = await ativoId();
  const spaces = await spacesAtivos();
  const selected = spaces.find((s) => s.slug === espaco) ?? null;
  const now = new Date();
  const since = new Date(now.getTime() - days * 24 * 3600e3).toISOString();

  let q = db
    .from("pieces")
    .select("id, codigo, title, space_id, format, mode, origem, caption, capa_rede, cover_url, media, published_at, scheduled_at, platform_urls, piece_metrics(*)").eq("space_id", sid)
    .or(`published_at.gte."${since}",and(published_at.is.null,stage.eq.Publicado,scheduled_at.gte."${since}")`)
    .order("published_at", { ascending: false, nullsFirst: false })
    .limit(500);
  if (selected) q = q.eq("space_id", selected.id);
  if (origem) q = q.eq("origem", origem);
  const { data: pieces, error } = await q;
  if (error) throw new Error(error.message);
  const bySpace = new Map(spaces.map((s) => [s.id, s]));

  // miniatura: a capa como está na rede (copiada pelo cron), senão a capa da peça, a primeira imagem ou o primeiro quadro do vídeo
  const thumbs = pieces.map((p) => {
    const media = parseMedia(p.media);
    const first = media.find((m) => m.type === "image") ?? media[0];
    if (p.capa_rede) return { url: p.capa_rede, type: "image" as const };
    return p.cover_url ? { url: p.cover_url, type: "image" as const } : first ? { url: first.url, type: first.type ?? ("image" as const) } : null;
  });
  const sign = await makeSigner(db, thumbs.map((t) => t?.url));
  const resolved = await Promise.all(thumbs.map(async (t) => (t && isStorageRef(t.url) ? { ...t, url: await sign(storagePath(t.url)) } : t)));

  const rows: ResultRow[] = pieces.map((p, i) => {
    const s = bySpace.get(p.space_id);
    const metrics = latestReadings(p.piece_metrics);
    const thumb = resolved[i];
    return {
      id: p.id,
      title: p.title,
      codigo: p.codigo,
      format: p.format,
      mode: p.mode,
      when: p.published_at ?? p.scheduled_at,
      spaceName: s?.name ?? null,
      tz: s?.timezone ?? "America/Sao_Paulo",
      urls: (p.platform_urls ?? {}) as Record<string, string>,
      origem: p.origem,
      thumb: thumb?.url ? { url: thumb.url, type: thumb.type } : null,
      leitura: leituraLabel(metrics),
      videoKeys: videoKeysOf(parseMedia(p.media), p.caption),
      metrics,
    };
  });

  const href = (o: { dias?: number; espaco?: string | null; origem?: string | null }) => {
    const u = new URLSearchParams();
    const d = o.dias ?? days;
    const e = o.espaco === undefined ? espaco : o.espaco;
    if (d !== 7) u.set("dias", String(d));
    if (e) u.set("espaco", e);
    const og = o.origem === undefined ? origem : o.origem;
    if (og) u.set("origem", og);
    const s = u.toString();
    return s ? `/resultados?${s}` : "/resultados";
  };

  return (
    <div className="space-y-4 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Período" className="flex gap-2">
          {PERIODS.map((d) => (
            <Chip key={d} href={href({ dias: d })} on={days === d}>
              {d} dias
            </Chip>
          ))}
        </nav>
        <FiltroSelect name="origem" label="Origem" value={origem ?? ""} options={[{ value: "", label: "Todas" }, { value: "forja", label: "FORJA" }, { value: "zernio", label: "Zernio" }]} />
      </div>
      {spaces.length > 1 && (
        <div className="snap-row -mx-4 flex gap-2 overflow-x-auto px-4">
          <Chip href={href({ espaco: null })} on={!selected}>
            Todos os espaços
          </Chip>
          {spaces.map((s) => (
            <Chip key={s.id} href={href({ espaco: s.slug })} on={selected?.id === s.id}>
              {s.name}
            </Chip>
          ))}
        </div>
      )}
      <ResultsView summary={summarize(rows, days, now)} days={days} />
    </div>
  );
}
