import type { DB } from "./data";
import { makeSigner } from "./data";
import { parseMedia, resolveMedia, resolveUrl, type ResolvedMedia } from "./media";
import type { Medidas, Problem } from "./revisor";

export type ReviewView = {
  nota: number | null;
  aprovado: boolean | null;
  problemas: Problem[];
  sugestoes: string[];
  medidas: Medidas;
  resumo: string | null;
  revisor: string | null;
  created_at: string;
  min_score?: number | null;
};

const COLS = "piece_id, nota, aprovado, problemas, sugestoes, medidas, resumo, revisor, min_score, created_at";

type Row = { piece_id: string; nota: number | null; aprovado: boolean | null; problemas: unknown; sugestoes: unknown; medidas: unknown; resumo: string | null; revisor: string | null; min_score: number | null; created_at: string };
const toView = (r: Row): ReviewView => ({
  nota: r.nota === null ? null : Number(r.nota),
  aprovado: r.aprovado,
  problemas: (r.problemas ?? []) as Problem[],
  sugestoes: (r.sugestoes ?? []) as string[],
  medidas: (r.medidas ?? {}) as Medidas,
  resumo: r.resumo,
  revisor: r.revisor,
  min_score: r.min_score === null ? null : Number(r.min_score),
  created_at: r.created_at,
});

/** Último parecer de cada peça. */
export async function latestReviews(db: DB, pieceIds: string[]) {
  const map = new Map<string, ReviewView>();
  if (!pieceIds.length) return map;
  const { data } = await db.from("piece_reviews").select(COLS).eq("status", "ok").in("piece_id", pieceIds).order("created_at", { ascending: false }).limit(500);
  for (const r of data ?? []) if (!map.has(r.piece_id)) map.set(r.piece_id, toView(r));
  return map;
}

/** Todos os pareceres da peça, o mais recente primeiro (aba Revisões). */
export async function allReviews(db: DB, pieceId: string) {
  const { data } = await db.from("piece_reviews").select(COLS).eq("status", "ok").eq("piece_id", pieceId).order("created_at", { ascending: false }).limit(50);
  return (data ?? []).map(toView);
}

export type VersionInfo = { n: number; message: string | null };

/** Última versão de cada peça ("v3 · corrigido: …"). */
export async function latestVersions(db: DB, pieceIds: string[]) {
  const map = new Map<string, VersionInfo>();
  if (!pieceIds.length) return map;
  const { data } = await db.from("piece_versions").select("piece_id, n, message").in("piece_id", pieceIds).order("n", { ascending: false }).limit(500);
  for (const v of data ?? []) if (!map.has(v.piece_id)) map.set(v.piece_id, { n: v.n, message: v.message });
  return map;
}

export type VersionView = VersionInfo & { media: ResolvedMedia[]; cover: string | null; caption: string; created_at: string };

/** Versões da peça com as mídias assinadas, da v1 em diante (seletor no detalhe). */
export async function pieceVersions(db: DB, pieceId: string): Promise<VersionView[]> {
  const { data } = await db.from("piece_versions").select("n, media, cover_url, caption, message, created_at").eq("piece_id", pieceId).order("n").limit(50);
  if (!data?.length) return [];
  const sign = await makeSigner(db, data.flatMap((v) => [v.cover_url, ...parseMedia(v.media).map((m) => m.url)]));
  return Promise.all(data.map(async (v) => ({ n: v.n, message: v.message, caption: v.caption, created_at: v.created_at, media: await resolveMedia(parseMedia(v.media), sign), cover: await resolveUrl(v.cover_url, sign) })));
}
