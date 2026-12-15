import { describe, expect, it, vi } from "vitest";
import { fetchPublishedPosts, knownPostIds, pieceFromZernioPost, type ZernioPost } from "./importar";

const space = { id: "s1", zernio_instagram_account_id: "ig-acc", zernio_youtube_account_id: "yt-acc" };
const reel: ZernioPost = {
  _id: "zp1",
  status: "published",
  content: "\nGPT Astra mudou o preço e quase ninguém viu o detalhe que muda a conta toda\n\nLink na bio.",
  mediaItems: [{ type: "video", url: "https://media.zernio.com/v.mp4", thumbnail: "https://media.zernio.com/thumb.jpg" }],
  platforms: [
    { platform: "instagram", accountId: { _id: "ig-acc" }, status: "published", publishedAt: "2026-12-10T22:30:05Z", platformPostUrl: "https://www.instagram.com/reel/ABC/", platformSpecificData: { trialParams: { graduationStrategy: "MANUAL" } } },
    { platform: "youtube", accountId: "yt-acc", status: "published", publishedAt: "2026-12-10T22:31:00Z", platformPostUrl: "https://youtube.com/shorts/XYZ", platformSpecificData: { title: "O preço do Astra mudou #shorts" } },
    { platform: "tiktok", accountId: "tt", status: "published" },
  ],
};

describe("pieceFromZernioPost", () => {
  it("vídeo no Instagram e YouTube: reel de teste, título com a 1ª linha (60), links, ids e capa", () => {
    expect(pieceFromZernioPost(reel, space)).toEqual({
      space_id: "s1",
      external_id: "zernio:zp1",
      origem: "zernio",
      title: "GPT Astra mudou o preço e quase ninguém viu o detalhe que mu",
      caption: "GPT Astra mudou o preço e quase ninguém viu o detalhe que muda a conta toda\n\nLink na bio.",
      format: "reel",
      mode: "trial",
      platforms: ["instagram", "youtube"],
      published_at: "2026-12-10T22:30:05.000Z",
      scheduled_at: "2026-12-10T22:30:05.000Z",
      platform_urls: { instagram: "https://www.instagram.com/reel/ABC/", youtube: "https://youtube.com/shorts/XYZ" },
      zernio_post_ids: { instagram: "zp1", youtube: "zp1" },
      cover_url: "https://media.zernio.com/thumb.jpg",
      media: [{ url: "https://media.zernio.com/v.mp4", type: "video" }],
      youtube_title: "O preço do Astra mudou #shorts",
    });
  });

  it("formato: várias imagens = carrossel, 1 imagem = post, só YouTube = short, story marcado = story", () => {
    const ig = (extra: Partial<ZernioPost>, psd?: Record<string, unknown>): ZernioPost => ({ _id: "x", content: "Legenda", publishedAt: "2026-12-10T10:00:00Z", platforms: [{ platform: "instagram", accountId: "ig-acc", platformSpecificData: psd }], ...extra });
    const imgs = (n: number) => Array.from({ length: n }, (_, i) => ({ type: "image", url: `https://media.zernio.com/${i}.jpg` }));
    expect(pieceFromZernioPost(ig({ mediaItems: imgs(3) }), space)).toMatchObject({ format: "carrossel", mode: "feed", cover_url: "https://media.zernio.com/0.jpg" });
    expect(pieceFromZernioPost(ig({ mediaItems: imgs(1) }), space)).toMatchObject({ format: "post", platforms: ["instagram"] });
    expect(pieceFromZernioPost(ig({ mediaItems: reel.mediaItems }, { contentType: "story" }), space)).toMatchObject({ format: "story" });
    expect(pieceFromZernioPost({ ...reel, platforms: [reel.platforms![1]] }, space)).toMatchObject({ format: "short", mode: "feed", platforms: ["youtube"], zernio_post_ids: { youtube: "zp1" } });
    expect(pieceFromZernioPost(ig({ content: "", mediaItems: imgs(1) }), space)).toMatchObject({ title: "Post de 2026-12-10" });
  });

  it("ignora post de outra conta, plataforma que falhou e post sem data", () => {
    expect(pieceFromZernioPost({ ...reel, platforms: [{ platform: "instagram", accountId: "outra" }] }, space)).toBeNull();
    expect(pieceFromZernioPost({ ...reel, platforms: [{ platform: "instagram", accountId: "ig-acc", status: "failed" }] }, space)).toBeNull();
    expect(pieceFromZernioPost({ _id: "y", platforms: [{ platform: "instagram", accountId: "ig-acc" }] }, space)).toBeNull();
    expect(pieceFromZernioPost(reel, { ...space, zernio_instagram_account_id: null })).toMatchObject({ platforms: ["youtube"], format: "short" });
  });
});

describe("knownPostIds e fetchPublishedPosts", () => {
  it("junta os ids de zernio_post_ids e de external_id zernio:<id> (rodar duas vezes não duplica)", () => {
    const ids = knownPostIds([
      { zernio_post_ids: { instagram: "a", youtube: "b" }, external_id: "2026-12-14-noticia" },
      { zernio_post_ids: {}, external_id: "zernio:c" },
      { zernio_post_ids: null, external_id: null },
    ]);
    expect([...ids].sort()).toEqual(["a", "b", "c"]);
  });

  it("pagina GET /posts?status=published por conta até acabar", async () => {
    const urls: string[] = [];
    const f = vi.fn(async (url: string) => {
      urls.push(url);
      const page = Number(new URL(url).searchParams.get("page"));
      return Response.json({ posts: Array.from({ length: page === 1 ? 100 : 3 }, (_, i) => ({ _id: `p${page}-${i}` })), pagination: { pages: 2 } });
    }) as never as typeof fetch;
    const posts = await fetchPublishedPosts("ig-acc", new Date("2026-11-15T00:00:00Z"), new Date("2026-12-15T00:00:00Z"), "k", f);
    expect(posts).toHaveLength(103);
    expect(urls).toHaveLength(2);
    const q = new URL(urls[0]).searchParams;
    expect([q.get("status"), q.get("accountId"), q.get("fromDate"), q.get("limit")]).toEqual(["published", "ig-acc", "2026-11-15T00:00:00.000Z", "100"]);
  });
});
