// Zernio: montador do payload de POST /posts, chamada HTTP e leitura de /analytics.
// Formato copiado dos scripts reais de publicação do Hermes (post.py, yt.py, c_astra.py, astra_trial.py).

import { parseMedia, type ResolvedMedia } from "./media";
import { toLocalNaive } from "./time";

export const ZERNIO_API = "https://zernio.com/api/v1";

export type Platform = "instagram" | "youtube";
export const PLATFORMS: Platform[] = ["instagram", "youtube"];
export type Format = "reel" | "carrossel" | "short" | "story" | "post";
export const FORMATS: Format[] = ["reel", "carrossel", "short", "story", "post"];

export type PieceForPost = {
  id: string;
  title: string;
  format: string;
  mode: string; // feed | trial
  caption: string;
  youtube_title?: string | null;
  scheduled_at: string | null;
};

export type SpaceForPost = {
  timezone: string;
  zernio_instagram_account_id: string | null;
  zernio_youtube_account_id: string | null;
};

export type ZernioMediaItem = { type: "video" | "image"; url: string; thumbnail?: string };
export type ZernioPlatformEntry = { platform: Platform; accountId: string; platformSpecificData?: Record<string, unknown> };
export type ZernioPostBody = {
  content: string;
  mediaItems: ZernioMediaItem[];
  platforms: ZernioPlatformEntry[];
  scheduledFor?: string;
  timezone?: string;
  publishNow?: true; // "Postar agora": sem scheduledFor
};

export class ZernioPayloadError extends Error {}

export function requestIdFor(pieceId: string, platform: Platform) {
  return `${pieceId}-${platform}`;
}

/** Título do YouTube: título próprio ou o da peça, com #shorts nos Shorts, até 100 caracteres. */
export function youtubeTitle(piece: Pick<PieceForPost, "title" | "youtube_title" | "format">) {
  const base = (piece.youtube_title || piece.title).trim();
  const tag = " #shorts";
  if (piece.format !== "short" || /#shorts\b/i.test(base)) return base.slice(0, 100);
  return base.slice(0, 100 - tag.length).trimEnd() + tag;
}

/**
 * Monta o corpo do POST /posts para uma plataforma.
 * Lança ZernioPayloadError com mensagem em português quando a peça não pode ser agendada.
 */
export function buildZernioPost(args: {
  piece: PieceForPost;
  space: SpaceForPost;
  platform: Platform;
  media: ResolvedMedia[];
  coverUrl: string | null;
  now?: Date;
  publishNow?: boolean;
}): { requestId: string; body: ZernioPostBody } {
  const { piece, space, platform, media, coverUrl } = args;
  const now = args.now ?? new Date();

  let when: Date | null = null;
  if (!args.publishNow) {
    if (!piece.scheduled_at) throw new ZernioPayloadError("A peça não tem data/hora prevista.");
    when = new Date(piece.scheduled_at);
    if (when.getTime() < now.getTime() - 60_000) throw new ZernioPayloadError("O horário previsto já passou. Mude a data/hora antes de aprovar.");
  }
  if (media.length === 0) throw new ZernioPayloadError("A peça não tem mídia.");
  if (media.some((m) => !m.url)) throw new ZernioPayloadError("Uma das mídias não pôde ser lida do Storage.");

  const accountId = platform === "instagram" ? space.zernio_instagram_account_id : space.zernio_youtube_account_id;
  if (!accountId) throw new ZernioPayloadError(`O espaço não tem conta Zernio de ${platform === "instagram" ? "Instagram" : "YouTube"}.`);

  const hasVideo = media.some((m) => m.type === "video");
  const trial = piece.mode === "trial";
  let mediaItems: ZernioMediaItem[] = media.map((m) => ({ type: m.type, url: m.url }));
  let platformSpecificData: Record<string, unknown> | undefined;

  if (platform === "instagram") {
    const psd: Record<string, unknown> = {};
    if (piece.format === "story") {
      if (trial) throw new ZernioPayloadError("Story não pode ser teste (trial).");
      psd.contentType = "story";
    } else if (piece.format === "carrossel") {
      if (trial) throw new ZernioPayloadError("Teste (trial) só vale para reel, não para carrossel.");
      if (media.length < 2) throw new ZernioPayloadError("Carrossel precisa de pelo menos 2 mídias.");
    } else if (piece.format === "post") {
      // post = 1 imagem no feed, sem platformSpecificData
      if (trial) throw new ZernioPayloadError("Teste (trial) só vale para reel, não para post.");
      if (media.length !== 1 || hasVideo) throw new ZernioPayloadError("Post precisa de exatamente 1 imagem.");
    } else {
      if (!hasVideo) throw new ZernioPayloadError("Reel precisa de um vídeo.");
      if (coverUrl) psd.instagramThumbnail = coverUrl;
      if (trial) psd.trialParams = { graduationStrategy: "MANUAL" };
    }
    if (Object.keys(psd).length) platformSpecificData = psd;
  } else {
    const videos = media.filter((m) => m.type === "video");
    if (videos.length !== 1) throw new ZernioPayloadError("No YouTube a peça precisa de exatamente 1 vídeo.");
    mediaItems = [{ type: "video", url: videos[0].url, ...(coverUrl ? { thumbnail: coverUrl } : {}) }];
    platformSpecificData = { title: youtubeTitle(piece), visibility: "public", madeForKids: false };
  }

  return {
    requestId: requestIdFor(piece.id, platform),
    body: {
      content: piece.caption,
      mediaItems,
      platforms: [{ platform, accountId, ...(platformSpecificData ? { platformSpecificData } : {}) }],
      ...(when ? { scheduledFor: toLocalNaive(when, space.timezone), timezone: space.timezone } : { publishNow: true as const }),
    },
  };
}

/**
 * Corpo do PUT /posts/:id para cada plataforma que já tem post no Zernio.
 * É o mesmo corpo do POST (buildZernioPost): platforms[] completo com accountId e
 * platformSpecificData (instagramThumbnail, trialParams, título do YouTube), porque o PUT substitui o post.
 */
export function buildZernioUpdates(args: {
  piece: PieceForPost;
  space: SpaceForPost;
  postIds: Record<string, string>;
  media: ResolvedMedia[];
  coverUrl: string | null;
  now?: Date;
}): { platform: Platform; postId: string; body: ZernioPostBody }[] {
  return PLATFORMS.filter((p) => args.postIds[p]).map((platform) => ({
    platform,
    postId: args.postIds[platform],
    body: buildZernioPost({ ...args, platform }).body,
  }));
}

/** Campos da peça que vão para o post no Zernio. */
const ZERNIO_FIELDS = ["caption", "scheduled_at", "cover_url", "media", "title", "youtube_title", "format", "mode"] as const;

// data compara o instante (o banco devolve "+00:00", o formulário "Z"); mídia compara só as URLs na ordem
const normalize = (field: string, v: unknown) =>
  field === "scheduled_at" ? (typeof v === "string" ? Date.parse(v) : null) : field === "media" ? parseMedia(v).map((m) => m.url) : (v ?? null);

/** Quais campos que importam ao Zernio mudaram entre a peça salva e a edição. */
export function zernioChangedFields(before: Record<string, unknown>, after: Record<string, unknown>) {
  return ZERNIO_FIELDS.filter((f) => after[f] !== undefined && JSON.stringify(normalize(f, before[f])) !== JSON.stringify(normalize(f, after[f])));
}

type FetchLike = typeof fetch;

export type CreateResult = { ok: true; id: string; status?: string; scheduledFor?: string } | { ok: false; error: string; httpStatus?: number };

/** Lê a resposta de POST/PUT /posts: id do post ou erro legível. */
async function readPostResponse(res: Response, fallbackId?: string): Promise<CreateResult> {
  const text = await res.text();
  let json: Record<string, unknown> | null = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  const post = (json?.post as Record<string, unknown> | undefined) ?? json ?? {};
  const id = ((post._id ?? post.id) as string | undefined) ?? fallbackId;
  if (res.ok && id) return { ok: true, id, status: post.status as string | undefined, scheduledFor: post.scheduledFor as string | undefined };
  const msg = (json?.error as string) || (json?.message as string) || text.slice(0, 300) || res.statusText;
  return { ok: false, httpStatus: res.status, error: `Zernio respondeu ${res.status}: ${msg}` };
}

/** POST /posts com x-request-id (idempotente). Nunca lança: devolve erro legível. */
export async function createZernioPost(body: ZernioPostBody, requestId: string, apiKey: string, fetchImpl: FetchLike = fetch): Promise<CreateResult> {
  let res: Response;
  try {
    res = await fetchImpl(`${ZERNIO_API}/posts`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "x-request-id": requestId },
      body: JSON.stringify(body),
      cache: "no-store",
    });
  } catch (e) {
    return { ok: false, error: `Sem resposta do Zernio: ${(e as Error).message}` };
  }
  return readPostResponse(res);
}

/** PUT /posts/:id com o corpo completo (platforms[] inteiro, como no POST). Nunca lança. */
export async function updateZernioPost(postId: string, body: ZernioPostBody, apiKey: string, fetchImpl: FetchLike = fetch): Promise<CreateResult> {
  let res: Response;
  try {
    res = await fetchImpl(`${ZERNIO_API}/posts/${encodeURIComponent(postId)}`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
  } catch (e) {
    return { ok: false, error: `Sem resposta do Zernio: ${(e as Error).message}` };
  }
  return readPostResponse(res, postId);
}

/** DELETE /posts/:id (só funciona enquanto o post não saiu). 404 conta como já apagado. */
export async function deleteZernioPost(postId: string, apiKey: string, fetchImpl: FetchLike = fetch): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetchImpl(`${ZERNIO_API}/posts/${encodeURIComponent(postId)}`, { method: "DELETE", headers: { Authorization: `Bearer ${apiKey}` }, cache: "no-store" });
    if (res.ok || res.status === 404) return { ok: true };
    return { ok: false, error: `Zernio respondeu ${res.status}: ${(await res.text()).slice(0, 200)}` };
  } catch (e) {
    return { ok: false, error: `Sem resposta do Zernio: ${(e as Error).message}` };
  }
}

// ---------------------------------------------------------------- analytics

export type ZernioAnalyticsPost = {
  _id?: string;
  latePostId?: string | null;
  publishedAt?: string | null;
  platform?: string;
  platformPostUrl?: string | null;
  thumbnailUrl?: string | null;
  mediaItems?: { type?: string; url?: string; thumbnail?: string | null }[];
  analytics?: Record<string, number | null | undefined | string>;
};

export type MetricsRow = {
  platform: Platform;
  zernio_post_id: string | null;
  published_at: string | null;
  platform_post_url: string | null;
  /** capa como está na rede (URL do CDN pode expirar: copiar para o Storage) */
  thumbnail_url: string | null;
  views: number | null;
  reach: number | null;
  likes: number | null;
  comments: number | null;
  saves: number | null;
  shares: number | null;
  avg_watch_seconds: number | null;
  completion_rate: number | null;
  engagement_rate: number | null;
};

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const positive = (v: unknown) => {
  const n = num(v);
  return n !== null && n > 0 ? n : null;
};

/** Capa do post na rede: thumbnailUrl do analytics, senão a capa (ou a imagem) do primeiro item. */
export function networkThumb(p: ZernioAnalyticsPost): string | null {
  const first = p.mediaItems?.[0];
  const url = p.thumbnailUrl || first?.thumbnail || (first?.type === "image" ? first.url : null) || null;
  return url && /^https:\/\//.test(url) ? url : null;
}

/** Um item de GET /analytics → linha de piece_metrics. */
export function mapAnalyticsPost(p: ZernioAnalyticsPost): MetricsRow {
  const a = p.analytics ?? {};
  const platform = (p.platform === "youtube" ? "youtube" : "instagram") as Platform;
  const igAvgMs = positive(a.igReelsAvgWatchTime);
  const ytAvg = positive(a.averageViewDuration);
  return {
    platform,
    zernio_post_id: p.latePostId ?? p._id ?? null,
    published_at: p.publishedAt ?? null,
    platform_post_url: p.platformPostUrl ?? null,
    thumbnail_url: networkThumb(p),
    views: num(a.views),
    // YouTube não informa alcance (vem 0): guardamos vazio em vez de zero falso
    reach: platform === "youtube" ? positive(a.reach) : num(a.reach),
    likes: num(a.likes),
    comments: num(a.comments),
    saves: platform === "youtube" ? positive(a.saves) : num(a.saves),
    shares: num(a.shares),
    avg_watch_seconds: igAvgMs !== null ? Math.round(igAvgMs / 100) / 10 : ytAvg,
    completion_rate: positive(a.completionRate),
    engagement_rate: num(a.engagementRate),
  };
}

/** Casa os posts do analytics com as peças pelo id do post no Zernio (latePostId). */
export function matchMetrics(pieces: { id: string; zernio_post_ids: Record<string, string> }[], posts: ZernioAnalyticsPost[]) {
  const byPostId = new Map<string, ZernioAnalyticsPost>();
  for (const p of posts) {
    if (p.latePostId) byPostId.set(p.latePostId, p);
    if (p._id) byPostId.set(p._id, p);
  }
  const out: { pieceId: string; row: MetricsRow }[] = [];
  for (const piece of pieces) {
    for (const [platform, postId] of Object.entries(piece.zernio_post_ids ?? {})) {
      const hit = byPostId.get(postId);
      if (hit && (hit.platform ?? platform) === platform) out.push({ pieceId: piece.id, row: mapAnalyticsPost({ ...hit, platform }) });
    }
  }
  return out;
}

/** GET /analytics paginado para uma plataforma. */
export async function fetchAnalytics(platform: Platform, fromDate: string, toDate: string, apiKey: string, fetchImpl: FetchLike = fetch) {
  const posts: ZernioAnalyticsPost[] = [];
  for (let page = 1; page <= 20; page++) {
    const url = `${ZERNIO_API}/analytics?platform=${platform}&fromDate=${fromDate}&toDate=${toDate}&limit=100&page=${page}`;
    const res = await fetchImpl(url, { headers: { Authorization: `Bearer ${apiKey}` }, cache: "no-store" });
    if (!res.ok) throw new Error(`Zernio /analytics ${platform} respondeu ${res.status}`);
    const json = (await res.json()) as { posts?: ZernioAnalyticsPost[]; data?: ZernioAnalyticsPost[]; pagination?: { pages?: number } };
    posts.push(...(json.posts ?? json.data ?? []));
    const pages = json.pagination?.pages ?? 1;
    if (page >= pages) break;
  }
  return posts;
}
