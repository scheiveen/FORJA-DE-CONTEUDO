import { cronAuthorized } from "@/lib/cron-auth";
import { addEvent } from "@/lib/data";
import { fetchPublishedPosts, IMPORT_DAYS, knownPostIds, pieceFromZernioPost, type ZernioPost } from "@/lib/importar";
import { pickStage, STAGE_PUBLISHED } from "@/lib/pieces";
import { registrarIntegracao, zernioKeys } from "@/lib/integracoes-server";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 60;

// Cada espaço usa a própria chave do Zernio (ou ZERNIO_API_KEY, se for espaço antigo sem integração); erro de um não para os outros.
// GET /api/cron/importar-zernio — cria peças em Publicado para os posts dos últimos 30 dias que saíram direto pelo Zernio.
// Idempotente: casa por zernio_post_ids e por external_id "zernio:<id do post>" (único por espaço).
export async function GET(req: Request) {
  if (!cronAuthorized(req)) return Response.json({ error: "unauthorized" }, { status: 401 });
  const db = createAdminClient();
  const now = new Date();
  const from = new Date(now.getTime() - IMPORT_DAYS * 86400e3);
  const { data: spaces, error } = await db.from("spaces").select("*");
  if (error) return Response.json({ error: error.message }, { status: 500 });

  let checked = 0;
  let created = 0;
  let skipped = 0;
  const errors: string[] = [];
  const bySpace: Record<string, { checked: number; created: number }> = {};

  const keyFor = zernioKeys(db);
  let comChave = 0;
  for (const space of spaces) {
    const accounts = [...new Set([space.zernio_instagram_account_id, space.zernio_youtube_account_id].filter((a): a is string => !!a))];
    if (!accounts.length) continue;
    // cada espaço com a própria chave; sem Zernio conectado, fica de fora (o checklist do espaço mostra)
    const apiKey = await keyFor(space);
    if (!apiKey) continue;
    comChave++;
    const posts = new Map<string, ZernioPost>();
    try {
      for (const acc of accounts) for (const p of await fetchPublishedPosts(acc, from, now, apiKey)) if (p?._id) posts.set(p._id, p);
    } catch (e) {
      errors.push(`${space.slug}: ${(e as Error).message}`);
      await registrarIntegracao(db, space.id, "zernio", (e as Error).message, space.name);
      continue;
    }
    await registrarIntegracao(db, space.id, "zernio", null, space.name);

    const { data: existing, error: exErr } = await db.from("pieces").select("zernio_post_ids, external_id").eq("space_id", space.id).neq("zernio_post_ids", "{}").order("created_at", { ascending: false }).limit(5000);
    if (exErr) {
      errors.push(`${space.slug}: ${exErr.message}`);
      continue;
    }
    const known = knownPostIds(existing);
    const stat = (bySpace[space.slug] = { checked: posts.size, created: 0 });
    checked += posts.size;

    for (const post of posts.values()) {
      if (known.has(post._id)) {
        skipped++;
        continue;
      }
      const piece = pieceFromZernioPost(post, space);
      if (!piece) {
        skipped++;
        continue;
      }
      const { data: row, error: insErr } = await db
        .from("pieces")
        .insert({ ...piece, media: piece.media as never, stage: pickStage(space.stages, STAGE_PUBLISHED) })
        .select("id")
        .single();
      if (insErr) {
        // 23505 = outra execução criou a mesma peça agora há pouco
        if (insErr.code === "23505") skipped++;
        else errors.push(`${space.slug} ${post._id}: ${insErr.message}`);
        continue;
      }
      known.add(post._id);
      created++;
      stat.created++;
      await addEvent(db, row.id, "imported", "Importada do Zernio", { zernio_post_id: post._id }, "cron");
    }
  }

  if (!comChave) return Response.json({ error: "Nenhum espaço com Zernio conectado (nem ZERNIO_API_KEY)", checked, created, skipped, errors }, { status: 503 });
  return Response.json({ checked, created, skipped, errors, spaces: bySpace }, { status: errors.length && !created && !skipped ? 502 : 200 });
}
