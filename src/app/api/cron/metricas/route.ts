import { timingSafeEqual } from "node:crypto";
import { addEvent } from "@/lib/data";
import { pickStage, STAGE_PUBLISHED, zernioIds } from "@/lib/pieces";
import { createAdminClient } from "@/lib/supabase/admin";
import { addDays } from "@/lib/time";
import { fetchAnalytics, matchMetrics, type Platform, type ZernioAnalyticsPost } from "@/lib/zernio";

const H48 = 48 * 3600 * 1000;

function authorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  const got = req.headers.get("authorization") ?? "";
  if (!secret) return false;
  const a = Buffer.from(got);
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

// GET /api/cron/metricas — grava métricas do Zernio das peças publicadas há 48h ou mais (uma vez por peça/plataforma)
export async function GET(req: Request) {
  if (!authorized(req)) return Response.json({ error: "unauthorized" }, { status: 401 });
  const apiKey = process.env.ZERNIO_API_KEY?.trim();
  if (!apiKey) return Response.json({ error: "ZERNIO_API_KEY não configurada" }, { status: 503 });

  const db = createAdminClient();
  const now = Date.now();
  const cutoff = new Date(now - H48).toISOString();
  const since = new Date(now - 30 * 24 * 3600 * 1000).toISOString();

  const { data: pieces, error } = await db
    .from("pieces")
    .select("id, stage, scheduled_at, published_at, platform_urls, zernio_post_ids, space:spaces(stages), piece_metrics(platform)")
    .not("scheduled_at", "is", null)
    .lte("scheduled_at", cutoff)
    .gte("scheduled_at", since)
    .neq("zernio_post_ids", "{}");
  if (error) return Response.json({ error: error.message }, { status: 500 });

  const pending = pieces
    .map((p) => {
      const have = new Set(p.piece_metrics.map((m) => m.platform));
      const ids = Object.fromEntries(Object.entries(zernioIds(p.zernio_post_ids)).filter(([pl]) => !have.has(pl)));
      return { ...p, ids };
    })
    .filter((p) => Object.keys(p.ids).length > 0);
  if (!pending.length) return Response.json({ checked: 0, saved: 0 });

  const platforms = [...new Set(pending.flatMap((p) => Object.keys(p.ids)))] as Platform[];
  const fromDate = addDays(pending.map((p) => p.scheduled_at!.slice(0, 10)).sort()[0], -1);
  const toDate = new Date(now).toISOString().slice(0, 10);
  const posts: ZernioAnalyticsPost[] = [];
  for (const pl of platforms) {
    try {
      posts.push(...(await fetchAnalytics(pl, fromDate, toDate, apiKey)));
    } catch (e) {
      return Response.json({ error: (e as Error).message }, { status: 502 });
    }
  }

  const matches = matchMetrics(
    pending.map((p) => ({ id: p.id, zernio_post_ids: p.ids })),
    posts,
  ).filter((m) => !m.row.published_at || new Date(m.row.published_at).getTime() <= now - H48);

  let saved = 0;
  for (const { pieceId, row } of matches) {
    const { platform, zernio_post_id, published_at, platform_post_url, ...metrics } = row;
    const { error: upErr } = await db.from("piece_metrics").upsert(
      { piece_id: pieceId, platform, ...metrics, source: "zernio", raw: { zernio_post_id, published_at, platform_post_url }, fetched_at: new Date().toISOString() },
      { onConflict: "piece_id,platform" },
    );
    if (upErr) continue;
    saved++;
    const piece = pending.find((p) => p.id === pieceId)!;
    const urls = { ...((piece.platform_urls ?? {}) as Record<string, string>), ...(platform_post_url ? { [platform]: platform_post_url } : {}) };
    const stages = (piece.space as unknown as { stages: string[] } | null)?.stages ?? [];
    await db
      .from("pieces")
      .update({ platform_urls: urls, published_at: piece.published_at ?? published_at, stage: pickStage(stages, STAGE_PUBLISHED) })
      .eq("id", pieceId);
    await addEvent(db, pieceId, "metrics", `Métricas 48h (${platform}): ${metrics.views ?? 0} views`, {}, "cron");
  }

  return Response.json({ checked: pending.length, saved });
}
