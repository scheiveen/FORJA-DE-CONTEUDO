import { cronAuthorized } from "@/lib/cron-auth";
import { salvarCapaRede } from "@/lib/capa-rede";
import { addEvent } from "@/lib/data";
import { pickStage, STAGE_PUBLISHED, zernioIds } from "@/lib/pieces";
import { LEITURA_MS, leituraPendente, type Leitura } from "@/lib/resultados";
import { registrarIntegracao, zernioKeys } from "@/lib/integracoes-server";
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
  const db = createAdminClient();
  const now = Date.now();
  const cutoff = new Date(now - LEITURA_MS["48h"]).toISOString();
  const since = new Date(now - 30 * 24 * 3600 * 1000).toISOString();

  const { data: pieces, error } = await db
    .from("pieces")
    .select("id, stage, space_id, scheduled_at, published_at, platform_urls, zernio_post_ids, space:spaces(*), piece_metrics(platform, leitura)")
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
    .select("id, space_id, scheduled_at, published_at, zernio_post_ids, space:spaces(*)")
    .is("capa_rede", null)
    .not("scheduled_at", "is", null)
    .lte("scheduled_at", new Date(now).toISOString())
    .neq("zernio_post_ids", "{}")
    .order("scheduled_at", { ascending: false })
    .limit(CAPAS_POR_RODADA);
  if (capaErr) return Response.json({ error: capaErr.message }, { status: 500 });
  const capas = semCapa.filter((p) => Object.keys(zernioIds(p.zernio_post_ids)).length > 0);

  if (!pending.length && !capas.length) return Response.json({ checked: 0, saved: 0, capas: 0 });

  // uma consulta por chave do Zernio e plataforma: cada espaço com a sua (ou ZERNIO_API_KEY, se for espaço antigo sem integração)
  type SpaceRow = { id: string; name: string; slug: string; usa_chave_env?: boolean };
  const spaceOf = (p: { space_id: string; space: unknown }) => (p.space as SpaceRow | null) ?? ({ id: p.space_id, name: "", slug: "" } as SpaceRow);
  const keyFor = zernioKeys(db);
  const groups = new Map<string, { spaces: Map<string, SpaceRow>; platforms: Set<Platform>; dates: string[] }>();
  let semChave = 0;
  for (const p of [...pending.map((x) => ({ ...x, pls: Object.keys(x.ids) })), ...capas.map((x) => ({ ...x, pls: Object.keys(zernioIds(x.zernio_post_ids)) }))]) {
    const space = spaceOf(p);
    const key = await keyFor(space);
    if (!key) {
      semChave++;
      continue;
    }
    const g = groups.get(key) ?? { spaces: new Map<string, SpaceRow>(), platforms: new Set<Platform>(), dates: [] as string[] };
    g.spaces.set(space.id, space);
    for (const pl of p.pls) g.platforms.add(pl as Platform);
    g.dates.push((p.published_at ?? p.scheduled_at!).slice(0, 10));
    groups.set(key, g);
  }
  if (!groups.size) return Response.json({ error: "Nenhum espaço com Zernio conectado (nem ZERNIO_API_KEY)", checked: 0, saved: 0, semChave }, { status: 503 });

  const toDate = new Date(now).toISOString().slice(0, 10);
  const posts: ZernioAnalyticsPost[] = [];
  const errors: string[] = [];
  for (const [apiKey, g] of groups) {
    const fromDate = addDays(g.dates.sort()[0], -1);
    let erro: string | null = null;
    for (const pl of g.platforms) {
      try {
        posts.push(...(await fetchAnalytics(pl, fromDate, toDate, apiKey)));
      } catch (e) {
        erro = (e as Error).message;
        break;
      }
    }
    // erro de uma chave não para os outros espaços: vira alerta integracao_erro dos espaços dela
    for (const sp of g.spaces.values()) await registrarIntegracao(db, sp.id, "zernio", erro, sp.name);
    if (erro) errors.push(`${[...g.spaces.values()].map((sp) => sp.slug).join(",")}: ${erro}`);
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

  return Response.json({ checked: pending.length, saved, leituras, capas: capasSalvas, errors, ...(semChave ? { semChave } : {}) }, { status: errors.length && !posts.length ? 502 : 200 });
}
