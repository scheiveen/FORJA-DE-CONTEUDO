// Mídias de uma peça: URL externa (https://...) ou arquivo no bucket privado "midias",
// gravado como "storage://<caminho>" e trocado por signed URL na hora de mostrar/publicar.

export type MediaType = "video" | "image";
export type MediaItem = { url: string; type?: MediaType };
export type ResolvedMedia = { url: string; type: MediaType };

export const STORAGE_PREFIX = "storage://";
export const MEDIA_BUCKET = "midias";

const VIDEO_EXT = /\.(mp4|mov|m4v|webm)(\?|#|$)/i;

export function isStorageRef(url: string) {
  return url.startsWith(STORAGE_PREFIX);
}

export function storagePath(url: string) {
  return url.slice(STORAGE_PREFIX.length);
}

export function inferMediaType(url: string): MediaType {
  return VIDEO_EXT.test(url) ? "video" : "image";
}

/** Normaliza o jsonb `media` (aceita strings soltas ou objetos) numa lista de itens válidos. */
export function parseMedia(value: unknown): MediaItem[] {
  if (!Array.isArray(value)) return [];
  const out: MediaItem[] = [];
  for (const v of value) {
    const url = typeof v === "string" ? v : v && typeof v === "object" && typeof (v as { url?: unknown }).url === "string" ? (v as { url: string }).url : null;
    if (!url || !url.trim()) continue;
    const t = v && typeof v === "object" ? (v as { type?: unknown }).type : undefined;
    out.push({ url: url.trim(), type: t === "video" || t === "image" ? t : inferMediaType(url) });
  }
  return out;
}

export function isAllowedMediaUrl(url: string) {
  return isStorageRef(url) ? storagePath(url).length > 0 && !storagePath(url).includes("..") : /^https:\/\//i.test(url);
}

/** Troca cada storage:// por signed URL (função injetada), mantendo a ordem. */
export async function resolveMedia(items: MediaItem[], sign: (path: string) => Promise<string | null>): Promise<ResolvedMedia[]> {
  return Promise.all(
    items.map(async (m) => ({
      type: m.type ?? inferMediaType(m.url),
      url: isStorageRef(m.url) ? ((await sign(storagePath(m.url))) ?? "") : m.url,
    })),
  );
}

export async function resolveUrl(url: string | null | undefined, sign: (path: string) => Promise<string | null>) {
  if (!url) return null;
  return isStorageRef(url) ? sign(storagePath(url)) : url;
}
