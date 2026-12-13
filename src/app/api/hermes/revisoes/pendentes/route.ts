import { makeSigner } from "@/lib/data";
import { bad, hermesRoute } from "@/lib/hermes-api";
import { inferMediaType, isStorageRef, parseMedia, storagePath } from "@/lib/media";
import { DEFAULT_CRITERIA, STAGE_REVIEW } from "@/lib/revisor";

// GET /api/hermes/revisoes/pendentes?space=rush — peças em Revisão (espaços com revisor ligado), com mídias assinadas (6h), legenda e critérios
export const GET = hermesRoute(async (req, { db }) => {
  const slug = new URL(req.url).searchParams.get("space");
  let q = db
    .from("pieces")
    .select(
      "id, title, format, mode, platforms, caption, youtube_title, media, cover_url, scheduled_at, updated_at, space:spaces!inner(slug, name, timezone, review_enabled, review_criteria, review_min_score)",
    )
    .eq("stage", STAGE_REVIEW)
    .eq("space.review_enabled", true)
    .order("scheduled_at", { ascending: true, nullsFirst: false })
    .limit(50);
  if (slug) q = q.eq("space.slug", slug);
  const { data, error } = await q;
  if (error) return bad(error.message, 500);
  const pieces = data ?? [];
  const sign = await makeSigner(
    db,
    pieces.flatMap((p) => [...parseMedia(p.media).map((m) => m.url), p.cover_url]),
    6 * 3600,
  );
  const url = async (u: string | null) => (!u ? null : isStorageRef(u) ? await sign(storagePath(u)) : u);
  const out = await Promise.all(
    pieces.map(async ({ space, media, cover_url, updated_at, ...p }) => {
      const s = space as unknown as { slug: string; name: string; timezone: string; review_criteria: string | null; review_min_score: number };
      return {
        ...p,
        versao: updated_at,
        media: await Promise.all(parseMedia(media).map(async (m) => ({ ref: m.url, type: m.type ?? inferMediaType(m.url), url: await url(m.url) }))),
        cover: cover_url ? { ref: cover_url, url: await url(cover_url) } : null,
        space: { slug: s.slug, name: s.name, timezone: s.timezone },
        criterios: s.review_criteria?.trim() || DEFAULT_CRITERIA,
        nota_minima: Number(s.review_min_score),
      };
    }),
  );
  return Response.json({ pieces: out });
});
