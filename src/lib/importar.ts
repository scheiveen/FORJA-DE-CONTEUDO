// Importa para a FORJA os posts que saíram direto pelo Zernio, para a tela Resultados medir todos.
// Docs: https://docs.zernio.com/posts/list-posts (GET /posts com status, accountId, fromDate, toDate, page).

import { inferMediaType, isAllowedMediaUrl, type MediaItem } from "./media";
import { ZERNIO_API, type Format, type Platform } from "./zernio";

export type ZernioPostTarget = {
  platform: string;
  accountId?: string | { _id?: string } | null;
  status?: string;
  publishedAt?: string | null;
  platformPostUrl?: string | null;
  platformSpecificData?: Record<string, unknown> | null;
};
export type ZernioPost = {
  _id: string;
  status?: string;
  content?: string | null;
  publishedAt?: string | null;
  scheduledFor?: string | null;
  mediaItems?: { type?: string; url?: string; thumbnail?: string | null }[];
  platforms?: ZernioPostTarget[];
};
export type SpaceForImport = { id: string; zernio_instagram_account_id: string | null; zernio_youtube_account_id: string | null };

export type ImportedPiece = {
  space_id: string;
  external_id: string;
  origem: "zernio";
  title: string;
  caption: string;
  format: Format;
  mode: "feed" | "trial";
  platforms: Platform[];
  published_at: string;
  scheduled_at: string;
  platform_urls: Record<string, string>;
  zernio_post_ids: Record<string, string>;
  cover_url: string | null;
  media: MediaItem[];
  youtube_title: string | null;
};

export const IMPORT_DAYS = 30;
const PAGE = 100;
const accId = (a: ZernioPostTarget["accountId"]) => (typeof a === "string" ? a : (a?._id ?? ""));
const https = (v: unknown) => (typeof v === "string" && /^https:\/\//i.test(v) && isAllowedMediaUrl(v) ? v : null);

/** GET /posts?status=published de uma conta, paginado (até 20 páginas de 100). */
export async function fetchPublishedPosts(accountId: string, from: Date, to: Date, apiKey: string, f: typeof fetch = fetch): Promise<ZernioPost[]> {
  const out: ZernioPost[] = [];
  for (let page = 1; page <= 20; page++) {
    const q = new URLSearchParams({ status: "published", accountId, fromDate: from.toISOString(), toDate: to.toISOString(), limit: String(PAGE), page: String(page) });
    const res = await f(`${ZERNIO_API}/posts?${q}`, { headers: { Authorization: `Bearer ${apiKey}` }, cache: "no-store", signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(`Zernio /posts respondeu ${res.status}`);
    const json = (await res.json()) as { posts?: ZernioPost[]; pagination?: { pages?: number } };
    const posts = json.posts ?? [];
    out.push(...posts);
    if (posts.length < PAGE || page >= (json.pagination?.pages ?? Infinity)) break;
  }
  return out;
}

/** Ids de post do Zernio que já têm peça (zernio_post_ids ou external_id "zernio:<id>"). */
export function knownPostIds(pieces: { zernio_post_ids: unknown; external_id: string | null }[]) {
  const ids = new Set<string>();
  for (const p of pieces) {
    if (p.zernio_post_ids && typeof p.zernio_post_ids === "object") for (const v of Object.values(p.zernio_post_ids as Record<string, unknown>)) if (typeof v === "string") ids.add(v);
    if (p.external_id?.startsWith("zernio:")) ids.add(p.external_id.slice(7));
  }
  return ids;
}

/**
 * Post publicado do Zernio → peça em Publicado. null = não é das contas do espaço ou não tem data de publicação.
 * Formato: story se o Zernio marcou; vídeo = reel (short se saiu só no YouTube); várias imagens = carrossel; 1 imagem = post.
 */
export function pieceFromZernioPost(post: ZernioPost, space: SpaceForImport): ImportedPiece | null {
  const account: Record<string, string | null> = { instagram: space.zernio_instagram_account_id, youtube: space.zernio_youtube_account_id };
  const seen = new Set<string>();
  const targets = (post.platforms ?? []).filter((t) => {
    const mine = (t.platform === "instagram" || t.platform === "youtube") && !!account[t.platform] && accId(t.accountId) === account[t.platform];
    const published = !t.status || t.status === "published";
    if (!mine || !published || seen.has(t.platform)) return false;
    seen.add(t.platform);
    return true;
  });
  if (!targets.length) return null;
  const when = [...targets.map((t) => t.publishedAt), post.publishedAt, post.scheduledFor].find((d) => d && !Number.isNaN(Date.parse(d)));
  if (!when) return null;
  const publishedAt = new Date(when).toISOString();

  const media: MediaItem[] = (post.mediaItems ?? []).flatMap((m) => {
    const url = https(m.url);
    return url ? [{ url, type: m.type === "video" || m.type === "image" ? m.type : inferMediaType(url) }] : [];
  });
  const hasVideo = media.some((m) => m.type === "video");
  const ig = targets.find((t) => t.platform === "instagram");
  const yt = targets.find((t) => t.platform === "youtube");
  const igData = ig?.platformSpecificData ?? {};

  let format: Format = "post";
  if (igData.contentType === "story") format = "story";
  else if (hasVideo) format = ig ? "reel" : "short";
  else if (media.length > 1) format = "carrossel";

  const caption = (post.content ?? "").trim();
  const firstLine = caption.split(/\r?\n/).find((l) => l.trim())?.trim() ?? "";
  const platforms = targets.map((t) => t.platform as Platform);
  const ytTitle = yt?.platformSpecificData?.title;

  return {
    space_id: space.id,
    external_id: `zernio:${post._id}`,
    origem: "zernio",
    title: firstLine.slice(0, 60) || `Post de ${publishedAt.slice(0, 10)}`,
    caption,
    format,
    mode: format === "reel" && igData.trialParams ? "trial" : "feed",
    platforms,
    published_at: publishedAt,
    scheduled_at: publishedAt, // o cron de métricas procura pela data prevista
    platform_urls: Object.fromEntries(targets.flatMap((t) => (https(t.platformPostUrl) ? [[t.platform, t.platformPostUrl as string]] : []))),
    zernio_post_ids: Object.fromEntries(platforms.map((p) => [p, post._id])),
    cover_url: https(igData.instagramThumbnail) ?? https(post.mediaItems?.[0]?.thumbnail) ?? media.find((m) => m.type === "image")?.url ?? null,
    media,
    youtube_title: typeof ytTitle === "string" && ytTitle.trim() ? ytTitle.trim().slice(0, 100) : null,
  };
}
