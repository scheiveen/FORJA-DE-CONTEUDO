import type { DB } from "./data";
import type { Problem } from "./revisor/types";

export type ReviewView = { status: string; nota: number | null; aprovado: boolean | null; problemas: Problem[]; sugestoes: string[]; resumo: string | null; erro: string | null; created_at: string };

/** Último parecer de cada peça. */
export async function latestReviews(db: DB, pieceIds: string[]) {
  const map = new Map<string, ReviewView>();
  if (!pieceIds.length) return map;
  const { data } = await db
    .from("piece_reviews")
    .select("piece_id, status, nota, aprovado, problemas, sugestoes, resumo, erro, created_at")
    .in("piece_id", pieceIds)
    .order("created_at", { ascending: false })
    .limit(500);
  for (const r of data ?? [])
    if (!map.has(r.piece_id)) map.set(r.piece_id, { ...r, nota: r.nota === null ? null : Number(r.nota), problemas: (r.problemas ?? []) as Problem[], sugestoes: (r.sugestoes ?? []) as string[] });
  return map;
}
