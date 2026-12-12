import { describe, expect, it, vi } from "vitest";
import fixture from "./__fixtures__/zernio-analytics.json";
import { buildZernioPost, createZernioPost, deleteZernioPost, fetchAnalytics, mapAnalyticsPost, matchMetrics, youtubeTitle, ZernioPayloadError, type PieceForPost, type SpaceForPost } from "./zernio";

const NOW = new Date("2026-12-12T12:00:00Z");
const space: SpaceForPost = { timezone: "America/Sao_Paulo", zernio_instagram_account_id: "ig-acc", zernio_youtube_account_id: "yt-acc" };
const reel: PieceForPost = {
  id: "11111111-1111-1111-1111-111111111111",
  title: "GPT Astra mudou o preço",
  format: "reel",
  mode: "feed",
  caption: "Legenda\n\nLink na bio.",
  scheduled_at: "2026-12-12T22:30:00.000Z", // 19:30 em São Paulo
};
const video = [{ type: "video" as const, url: "https://cdn.test/v.mp4" }];

describe("buildZernioPost", () => {
  it("reel de feed no Instagram: capa como instagramThumbnail, hora local sem fuso", () => {
    const { requestId, body } = buildZernioPost({ piece: reel, space, platform: "instagram", media: video, coverUrl: "https://cdn.test/capa.jpg", now: NOW });
    expect(requestId).toBe(`${reel.id}-instagram`);
    expect(body).toEqual({
      content: "Legenda\n\nLink na bio.",
      mediaItems: [{ type: "video", url: "https://cdn.test/v.mp4" }],
      platforms: [{ platform: "instagram", accountId: "ig-acc", platformSpecificData: { instagramThumbnail: "https://cdn.test/capa.jpg" } }],
      scheduledFor: "2026-12-12T19:30:00",
      timezone: "America/Sao_Paulo",
    });
  });

  it("reel de teste leva trialParams MANUAL", () => {
    const { body } = buildZernioPost({ piece: { ...reel, mode: "trial" }, space, platform: "instagram", media: video, coverUrl: "https://cdn.test/capa.jpg", now: NOW });
    expect(body.platforms[0].platformSpecificData).toEqual({ instagramThumbnail: "https://cdn.test/capa.jpg", trialParams: { graduationStrategy: "MANUAL" } });
  });

  it("carrossel: imagens na ordem e sem platformSpecificData", () => {
    const imgs = [1, 2, 3].map((i) => ({ type: "image" as const, url: `https://cdn.test/slide-${i}.jpg` }));
    const { body } = buildZernioPost({ piece: { ...reel, format: "carrossel" }, space, platform: "instagram", media: imgs, coverUrl: null, now: NOW });
    expect(body.mediaItems.map((m) => m.url)).toEqual(imgs.map((m) => m.url));
    expect(body.platforms[0]).toEqual({ platform: "instagram", accountId: "ig-acc" });
  });

  it("story vira contentType story", () => {
    const { body } = buildZernioPost({ piece: { ...reel, format: "story" }, space, platform: "instagram", media: video, coverUrl: "https://cdn.test/capa.jpg", now: NOW });
    expect(body.platforms[0].platformSpecificData).toEqual({ contentType: "story" });
  });

  it("YouTube Short: title com #shorts e capa como thumbnail do vídeo", () => {
    const { requestId, body } = buildZernioPost({ piece: { ...reel, format: "short", mode: "trial" }, space, platform: "youtube", media: video, coverUrl: "https://cdn.test/capa.jpg", now: NOW });
    expect(requestId).toBe(`${reel.id}-youtube`);
    expect(body.mediaItems).toEqual([{ type: "video", url: "https://cdn.test/v.mp4", thumbnail: "https://cdn.test/capa.jpg" }]);
    expect(body.platforms[0]).toEqual({ platform: "youtube", accountId: "yt-acc", platformSpecificData: { title: "GPT Astra mudou o preço #shorts", visibility: "public", madeForKids: false } });
  });

  it("erros claros", () => {
    const run = (piece: Partial<PieceForPost>, extra: Partial<Parameters<typeof buildZernioPost>[0]> = {}) => () =>
      buildZernioPost({ piece: { ...reel, ...piece }, space, platform: "instagram", media: video, coverUrl: null, now: NOW, ...extra });
    expect(run({ scheduled_at: null })).toThrow(/data\/hora/);
    expect(run({ scheduled_at: "2026-12-11T10:00:00Z" })).toThrow(/já passou/);
    expect(run({}, { media: [] })).toThrow(/não tem mídia/);
    expect(run({ format: "carrossel", mode: "trial" })).toThrow(ZernioPayloadError);
    expect(run({}, { space: { ...space, zernio_instagram_account_id: null } })).toThrow(/conta Zernio de Instagram/);
    expect(run({}, { platform: "youtube", media: [{ type: "image", url: "https://x/a.jpg" }] })).toThrow(/exatamente 1 vídeo/);
  });
});

describe("youtubeTitle", () => {
  it("corta em 100 caracteres mantendo #shorts", () => {
    const t = youtubeTitle({ title: "a".repeat(150), youtube_title: null, format: "short" });
    expect(t.length).toBeLessThanOrEqual(100);
    expect(t.endsWith(" #shorts")).toBe(true);
  });
  it("não duplica #shorts e respeita título próprio", () => {
    expect(youtubeTitle({ title: "x", youtube_title: "Meu título #shorts", format: "short" })).toBe("Meu título #shorts");
  });
});

describe("createZernioPost", () => {
  it("manda x-request-id e devolve o _id", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ post: { _id: "zp1", status: "scheduled" } }), { status: 201 }));
    const { body, requestId } = buildZernioPost({ piece: reel, space, platform: "instagram", media: video, coverUrl: null, now: NOW });
    const r = await createZernioPost(body, requestId, "k", fetchMock as unknown as typeof fetch);
    expect(r).toEqual({ ok: true, id: "zp1", status: "scheduled", scheduledFor: undefined });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://zernio.com/api/v1/posts");
    expect((init.headers as Record<string, string>)["x-request-id"]).toBe(`${reel.id}-instagram`);
  });
  it("erro HTTP vira mensagem legível", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ error: "Duplicate content" }), { status: 409 }));
    const r = await createZernioPost({} as never, "id", "k", fetchMock as unknown as typeof fetch);
    expect(r).toEqual({ ok: false, httpStatus: 409, error: "Zernio respondeu 409: Duplicate content" });
  });
});

describe("deleteZernioPost", () => {
  it("404 conta como já apagado; outro erro vira mensagem", async () => {
    const f404 = vi.fn(async () => new Response("", { status: 404 }));
    expect(await deleteZernioPost("zp1", "k", f404 as unknown as typeof fetch)).toEqual({ ok: true });
    expect((f404.mock.calls[0] as unknown as [string, RequestInit])[1].method).toBe("DELETE");
    const f400 = vi.fn(async () => new Response("already published", { status: 400 }));
    expect(await deleteZernioPost("zp1", "k", f400 as unknown as typeof fetch)).toEqual({ ok: false, error: "Zernio respondeu 400: already published" });
  });
});

describe("analytics", () => {
  it("mapeia o fixture real do Instagram", () => {
    expect(mapAnalyticsPost(fixture.posts[0])).toEqual({
      platform: "instagram",
      zernio_post_id: "6b18114522af6c4a43f33bb7",
      published_at: "2026-12-08T21:03:46.000Z",
      platform_post_url: "https://www.instagram.com/reel/Dgs7MyVBIr4/",
      views: 1235,
      reach: 1061,
      likes: 43,
      comments: 0,
      saves: 0,
      shares: 0,
      avg_watch_seconds: 14.2,
      completion_rate: null,
      engagement_rate: 3.48,
    });
  });

  it("mapeia o fixture real do YouTube (sem alcance falso)", () => {
    const row = mapAnalyticsPost(fixture.posts[1]);
    expect(row).toMatchObject({ platform: "youtube", views: 206, reach: null, saves: null, likes: 3, avg_watch_seconds: null });
  });

  it("casa peças pelo id do post no Zernio", () => {
    const pieces: { id: string; zernio_post_ids: Record<string, string> }[] = [
      { id: "p1", zernio_post_ids: { instagram: "6b18114522af6c4a43f33bb7", youtube: "6b1804ef833ec86542ad4298" } },
      { id: "p2", zernio_post_ids: { instagram: "nao-existe" } },
    ];
    const out = matchMetrics(pieces, fixture.posts);
    expect(out.map((o) => [o.pieceId, o.row.platform, o.row.views])).toEqual([
      ["p1", "instagram", 1235],
      ["p1", "youtube", 206],
    ]);
  });

  it("pagina o /analytics", async () => {
    const pages = [
      { posts: [fixture.posts[0]], pagination: { page: 1, pages: 2 } },
      { posts: [fixture.posts[1]], pagination: { page: 2, pages: 2 } },
    ];
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(pages.shift())));
    const posts = await fetchAnalytics("instagram", "2026-12-01", "2026-12-12", "k", fetchMock as unknown as typeof fetch);
    expect(posts).toHaveLength(2);
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toContain("/analytics?platform=instagram&fromDate=2026-12-01&toDate=2026-12-12");
  });
});
