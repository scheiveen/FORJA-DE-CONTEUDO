import { addEvent } from "@/lib/data";
import { bad, hermesRoute, isUuid, readJson } from "@/lib/hermes-api";
import { pickStage, STAGE_PUBLISHED } from "@/lib/pieces";

type Ctx = { params: Promise<{ id: string }> };

// POST /api/hermes/pieces/:id/publicado  {published_at?, urls?: {instagram?, youtube?}}
export const POST = hermesRoute(async (req, { db }, ctx: Ctx) => {
  const { id } = await ctx.params;
  if (!isUuid(id)) return bad("id inválido");
  const body = (await readJson(req)) ?? {};
  const { data: piece } = await db.from("pieces").select("id, platform_urls, space:spaces(stages)").eq("id", id).maybeSingle();
  if (!piece) return bad("Peça não encontrada", 404);

  const when = body.published_at ? new Date(String(body.published_at)) : new Date();
  if (Number.isNaN(when.getTime())) return bad("published_at inválido");
  const urls: Record<string, string> = { ...((piece.platform_urls ?? {}) as Record<string, string>) };
  if (body.urls && typeof body.urls === "object") {
    for (const [k, v] of Object.entries(body.urls as Record<string, unknown>)) {
      if ((k === "instagram" || k === "youtube") && typeof v === "string" && /^https:\/\//.test(v)) urls[k] = v;
    }
  }
  const stages = (piece.space as unknown as { stages: string[] } | null)?.stages ?? [];
  const { data, error } = await db
    .from("pieces")
    .update({ stage: pickStage(stages, STAGE_PUBLISHED), published_at: when.toISOString(), platform_urls: urls })
    .eq("id", id)
    .select("*")
    .single();
  if (error) return bad(error.message, 500);
  await addEvent(db, id, "published", Object.values(urls).join("\n") || "Publicada", { urls }, "hermes");
  return Response.json({ piece: data });
});
