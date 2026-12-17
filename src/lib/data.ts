import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { MEDIA_BUCKET, isStorageRef, parseMedia, resolveMedia, resolveUrl, storagePath, type ResolvedMedia } from "./media";
import type { Plano } from "./plano";
import type { Database } from "./supabase/database.types";

export type DB = SupabaseClient<Database>;
export type Space = Database["public"]["Tables"]["spaces"]["Row"];
export type Piece = Database["public"]["Tables"]["pieces"]["Row"];
export type PieceEvent = Database["public"]["Tables"]["piece_events"]["Row"];
export type PieceMetrics = Database["public"]["Tables"]["piece_metrics"]["Row"];

/** zernioOk = o espaço da peça tem Zernio para publicar (chave e conta); false desabilita Aprovar/Agendar. */
export type PieceView = Piece & { space: Space; resolvedMedia: ResolvedMedia[]; resolvedCover: string | null; zernioOk: boolean };

export async function getSpaces(db: DB) {
  const { data, error } = await db.from("spaces").select("*").order("position").order("created_at");
  if (error) throw new Error(error.message);
  return data;
}

/** Assina vários caminhos do bucket de uma vez; devolve função de consulta. */
export async function makeSigner(db: DB, urls: (string | null | undefined)[], expiresIn = 3600) {
  const paths = [...new Set(urls.filter((u): u is string => !!u && isStorageRef(u)).map(storagePath))];
  const map = new Map<string, string>();
  if (paths.length) {
    const { data } = await db.storage.from(MEDIA_BUCKET).createSignedUrls(paths, expiresIn);
    for (const item of data ?? []) if (item.path && item.signedUrl) map.set(item.path, item.signedUrl);
  }
  return async (path: string) => map.get(path) ?? null;
}

/** Junta o espaço e troca storage:// por signed URLs para mostrar no navegador. */
export async function toViews(db: DB, pieces: Piece[], spaces: Space[]): Promise<PieceView[]> {
  const bySpace = new Map(spaces.map((s) => [s.id, s]));
  const all = pieces.flatMap((p) => [p.cover_url, ...parseMedia(p.media).map((m) => m.url)]);
  const [sign, zernio] = await Promise.all([makeSigner(db, all), zernioProntos(db, spaces)]);
  return Promise.all(
    pieces
      .filter((p) => bySpace.has(p.space_id))
      .map(async (p) => ({
        ...p,
        space: bySpace.get(p.space_id)!,
        resolvedMedia: await resolveMedia(parseMedia(p.media), sign),
        resolvedCover: await resolveUrl(p.cover_url, sign),
        zernioOk: zernio.has(p.space_id),
      })),
  );
}

/** Espaços que conseguem publicar no Zernio: integração própria sem erro, ou chave do servidor (espaço antigo), e uma conta escolhida. */
export async function zernioProntos(db: DB, spaces: Space[]) {
  const { data } = await db.from("space_integrations").select("space_id, status").eq("provider", "zernio");
  const own = new Map((data ?? []).map((r) => [r.space_id, r.status]));
  const env = !!process.env.ZERNIO_API_KEY?.trim();
  return new Set(
    spaces
      .filter((s) => s.zernio_instagram_account_id || s.zernio_youtube_account_id)
      .filter((s) => (own.has(s.id) ? own.get(s.id) !== "erro" : s.usa_chave_env !== false && env))
      .map((s) => s.id),
  );
}

/** Plano do roteiro com as imagens storage:// trocadas por signed URLs (as que não assinam viram null/somem). */
export async function resolvePlanos(db: DB, planos: (Plano | null)[]): Promise<(Plano | null)[]> {
  const sign = await makeSigner(db, planos.flatMap((p) => (p ? [...p.referencias, ...p.storyboard.map((c) => c.imagem)] : [])));
  return Promise.all(
    planos.map(async (p) => {
      if (!p) return null;
      const referencias = (await Promise.all(p.referencias.map((u) => resolveUrl(u, sign)))).filter((u): u is string => !!u);
      const storyboard = await Promise.all(p.storyboard.map(async (c) => ({ ...c, imagem: await resolveUrl(c.imagem, sign) })));
      return { ...p, referencias, storyboard };
    }),
  );
}

export async function addEvent(db: DB, pieceId: string, kind: string, message: string | null, data: Record<string, unknown> = {}, actor = "erick") {
  await db.from("piece_events").insert({ piece_id: pieceId, kind, message, data: data as never, actor });
}
