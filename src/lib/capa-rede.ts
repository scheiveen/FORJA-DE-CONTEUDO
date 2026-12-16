// Copia a capa do post na rede (CDN do Instagram expira; a do Zernio pode sumir) para o bucket "midias".
import type { SupabaseClient } from "@supabase/supabase-js";
import { MEDIA_BUCKET, STORAGE_PREFIX } from "./media";

const MAX_BYTES = 5 * 1024 * 1024;
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export function capaPath(spaceSlug: string, pieceId: string, platform: string, contentType: string) {
  const slug = spaceSlug.replace(/[^a-z0-9-]/gi, "") || "sem-espaco";
  return `${slug}/rede/${pieceId}-${platform}.${EXT[contentType] ?? "jpg"}`;
}

/** Baixa a imagem e grava no Storage. Devolve "storage://..." ou null se não for uma imagem válida. */
export async function salvarCapaRede(
  db: SupabaseClient,
  url: string,
  dest: { spaceSlug: string; pieceId: string; platform: string },
  fetchImpl: typeof fetch = fetch,
): Promise<string | null> {
  let res: Response;
  try {
    res = await fetchImpl(url, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
  } catch {
    return null;
  }
  const type = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (!res.ok || !type.startsWith("image/")) return null;
  const body = await res.arrayBuffer();
  if (!body.byteLength || body.byteLength > MAX_BYTES) return null;
  const path = capaPath(dest.spaceSlug, dest.pieceId, dest.platform, type);
  const { error } = await db.storage.from(MEDIA_BUCKET).upload(path, body, { contentType: type, upsert: true });
  return error ? null : STORAGE_PREFIX + path;
}
