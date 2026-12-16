import { cronAuthorized } from "@/lib/cron-auth";
import { salvarCapaRede } from "@/lib/capa-rede";
import { addEvent } from "@/lib/data";
import { pickStage, STAGE_PUBLISHED, zernioIds } from "@/lib/pieces";
import { LEITURA_MS, leituraPendente, type Leitura } from "@/lib/resultados";
import { createAdminClient } from "@/lib/supabase/admin";
import { addDays } from "@/lib/time";
import { fetchAnalytics, matchMetrics, type Platform, type ZernioAnalyticsPost } from "@/lib/zernio";

// GET /api/cron/metricas — grava as métricas do Zernio: uma leitura 48h depois de publicar e outra aos 7 dias
// (uma vez por peça, plataforma e leitura). Peça que entra já com 7 dias ou mais ganha só a de 7d.
// De quebra copia para o Storage a capa do post como está na rede (pieces.capa_rede), para a aba Resultados.
export const maxDuration = 60;
const CAPAS_POR_RODADA = 40;

export async function GET(req: Request) {
  if (!cronAuthorized(req)) return Response.json({ error: "unauthorized" }, { status: 401 });
  const apiKey = process.env.ZERNIO_API_KEY?.trim();
  if (!apiKey) return Response.json({ error: "ZERNIO_API_KEY não configurada" }, { status: 503 });

  const db = createAdminClient();
  const now = Date.now();
  const cutoff = new Date(now - LEITURA_MS["48h"]).toISOString();
  const since = new Date(now - 30 * 24 * 3600 * 1000).toISOString();

  const { data: pieces, error } = await db
    .from("pieces")
    .select("id, stage, scheduled_at, published_at, platform_urls, zernio_post_ids, space:spaces(stages), piece_metrics(platform, leitura)")
    .not("scheduled_at", "is", null)
    .lte("scheduled_at", cutoff)
    .gte("scheduled_at", since)
    .neq("zernio_post_ids", "{}");
  if (error) return Response.json({ error: error.message }, { status: 500 });

  // por peça: plataforma → leitura que falta agora
  const pending = pieces
    .map((p) => {
      const age = now - Date.parse(p.published_at ?? p.scheduled_at!);
      const want: Record<string, Leitura> = {};
      const ids: Record<string, string> = {};
      for (const [pl, postId] of Object.entries(zernioIds(p.zernio_post_ids))) {
        const l = leituraPendente(age, p.piece_metrics.filter((m) => m.platform === pl).map((m) => m.leitura));
        if (l) {
          want[pl] = l;
          ids[pl] = postId;
        }
      }
      return { ...p, ids, want };
    })
    .filter((p) => Object.keys(p.ids).length > 0);
  // peças publicadas pelo Zernio que ainda não têm a capa da rede (as mais novas primeiro)
  const { data: semCapa, error: capaErr } = await db
    .from("pieces")
    .select("id, scheduled_at, published_at, zernio_post_ids, space:spaces(slug)")
    .is("capa_rede", null)
    .not("scheduled_at", "is", null)
    .lte("scheduled_at", new Date(now).toISOString())
    .neq("zernio_post_ids", "{}")
    .order("scheduled_at", { ascending: false })
    .limit(CAPAS_POR_RODADA);
  if (capaErr) return Response.json({ error: capaErr.message }, { status: 500 });
  const capas = semCapa.filter((p) => Object.keys(zernioIds(p.zernio_post_ids)).length > 0);

  if (!pending.length && !capas.length) return Response.json({ checked: 0, saved: 0, capas: 0 });

  const platforms = [...new Set([...pending.flatMap((p) => Object.keys(p.ids)), ...capas.flatMap((p) => Object.keys(zernioIds(p.zernio_post_ids)))])] as Platform[];
  const dates = [...pending, ...capas].map((p) => (p.published_at ?? p.scheduled_at!).slice(0, 10)).sort();
  const fromDate = addDays(dates[0], -1);
  const toDate = new Date(now).toISOString().slice(0, 10);
  const posts: ZernioAnalyticsPost[] = [];
  for (const pl of platforms) {
    try {
      posts.push(...(await fetchAnalytics(pl, fromDate, toDate, apiKey)));
    } catch (e) {
      return Response.json({ error: (e as Error).message }, { status: 502 });
    }
  }

  const byId = new Map(pending.map((p) => [p.id, p]));
  // a data real de publicação (do Zernio) também tem que ter a idade da leitura
  const matches = matchMetrics(
    pending.map((p) => ({ id: p.id, zernio_post_ids: p.ids })),
    posts,
  ).filter((m) => !m.row.published_at || new Date(m.row.published_at).getTime() <= now - LEITURA_MS[byId.get(m.pieceId)!.want[m.row.platform]]);

  let saved = 0;
  const leituras: Record<Leitura, number> = { "48h": 0, "7d": 0 };
  for (const { pieceId, row } of matches) {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- a capa vai para pieces, não para piece_metrics
    const { platform, zernio_post_id, published_at, platform_post_url, thumbnail_url, ...metrics } = row;
    const piece = byId.get(pieceId)!;
    const leitura = piece.want[platform];
    const lido = new Date().toISOString();
    const { error: upErr } = await db.from("piece_metrics").upsert(
      { piece_id: pieceId, platform, leitura, ...metrics, source: "zernio", raw: { zernio_post_id, published_at, platform_post_url }, fetched_at: lido, lido_em: lido },
      { onConflict: "piece_id,platform,leitura" },
    );
    if (upErr) continue;
    saved++;
    leituras[leitura]++;
    const urls = { ...((piece.platform_urls ?? {}) as Record<string, string>), ...(platform_post_url ? { [platform]: platform_post_url } : {}) };
    const stages = (piece.space as unknown as { stages: string[] } | null)?.stages ?? [];
    await db
      .from("pieces")
      .update({ platform_urls: urls, published_at: piece.published_at ?? published_at, stage: pickStage(stages, STAGE_PUBLISHED) })
      .eq("id", pieceId);
    await addEvent(db, pieceId, "metrics", `Métricas ${leitura} (${platform}): ${metrics.views ?? 0} views`, { leitura }, "cron");
  }

  // capa da rede: Instagram primeiro (é a que aparece no feed), senão YouTube
  let capasSalvas = 0;
  const capaMatches = matchMetrics(
    capas.map((p) => ({ id: p.id, zernio_post_ids: zernioIds(p.zernio_post_ids) })),
    posts,
  ).sort((a, b) => (a.row.platform === "instagram" ? 0 : 1) - (b.row.platform === "instagram" ? 0 : 1));
  const feitas = new Set<string>();
  for (const { pieceId, row } of capaMatches) {
    if (feitas.has(pieceId) || !row.thumbnail_url) continue;
    const piece = capas.find((p) => p.id === pieceId)!;
    const slug = (piece.space as unknown as { slug: string } | null)?.slug ?? "";
    const ref = await salvarCapaRede(db, row.thumbnail_url, { spaceSlug: slug, pieceId, platform: row.platform });
    if (!ref) continue;
    feitas.add(pieceId);
    const { error: capaUpErr } = await db.from("pieces").update({ capa_rede: ref }).eq("id", pieceId);
    if (!capaUpErr) capasSalvas++;
  }

  return Response.json({ checked: pending.length, saved, leituras, capas: capasSalvas });
}
