// Excluir peças: cancela no Zernio o que ainda não saiu, tira o vínculo dos pedidos e apaga (métricas, eventos e revisões vão junto).
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./supabase/database.types";
import { zernioIds } from "./pieces";
import { deleteZernioPost } from "./zernio";

type DB = SupabaseClient<Database>;
export type DeleteResult = { deleted: string[]; errors: string[] };
/** Chave do Zernio do espaço da peça (integracoes-server.zernioKeys). */
export type KeyFor = (space: { id: string; usa_chave_env?: boolean | null }) => Promise<string | undefined>;

export async function deletePiecesCore(db: DB, pieceIds: string[], keyFor: KeyFor, cancel = deleteZernioPost): Promise<DeleteResult> {
  const out: DeleteResult = { deleted: [], errors: [] };
  if (!pieceIds.length) return out;
  const { data: pieces, error } = await db.from("pieces").select("id, codigo, space_id, published_at, zernio_post_ids, space:spaces(*)").in("id", pieceIds);
  if (error) return { deleted: [], errors: [error.message] };

  for (const p of pieces) {
    // agendada e ainda não publicada: cancela no Zernio para não sair depois de apagada
    const ids = p.published_at ? {} : zernioIds(p.zernio_post_ids);
    if (Object.keys(ids).length) {
      const space = (p.space as unknown as { id: string; usa_chave_env?: boolean } | null) ?? { id: p.space_id };
      const apiKey = await keyFor(space);
      if (!apiKey) {
        out.errors.push(`${p.codigo}: está agendada no Zernio e o espaço está sem o Zernio conectado para cancelar`);
        continue;
      }
      const fails: string[] = [];
      for (const [platform, postId] of Object.entries(ids)) {
        const r = await cancel(postId, apiKey);
        if (!r.ok) fails.push(`${platform}: ${r.error}`);
      }
      if (fails.length) {
        out.errors.push(`${p.codigo}: não consegui cancelar no Zernio (${fails.join(" | ")})`);
        continue;
      }
    }
    const { error: delErr } = await db.from("pieces").delete().eq("id", p.id);
    if (delErr) out.errors.push(`${p.codigo}: ${delErr.message}`);
    else out.deleted.push(p.id);
  }

  // pedidos que apontavam para as peças apagadas
  if (out.deleted.length) {
    const { data: reqs } = await db.from("requests").select("id, piece_ids").overlaps("piece_ids", out.deleted);
    for (const r of reqs ?? []) await db.from("requests").update({ piece_ids: r.piece_ids.filter((id) => !out.deleted.includes(id)) }).eq("id", r.id);
  }
  return out;
}
