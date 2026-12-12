import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

describe("approvePieceCore", () => {
  it("sem ZERNIO_API_KEY devolve erro claro e não toca no banco", async () => {
    const { approvePieceCore } = await import("./approve");
    const db = new Proxy({}, { get: () => { throw new Error("não devia acessar o banco"); } });
    const r = await approvePieceCore(db as never, "p1", undefined);
    expect(r).toEqual({ ok: false, message: "ZERNIO_API_KEY não está configurada no servidor. Nada foi enviado ao Zernio." });
  });

});

describe("syncScheduledCore", () => {
  const NOW = new Date("2026-12-12T12:00:00Z");
  const space = { id: "s1", timezone: "America/Sao_Paulo", zernio_instagram_account_id: "ig", zernio_youtube_account_id: "yt" } as never;
  const before = {
    id: "p1", space_id: "s1", title: "T", format: "reel", mode: "feed", platforms: ["instagram"], caption: "a", youtube_title: null,
    scheduled_at: "2026-12-12T22:30:00+00:00", cover_url: null, media: [{ url: "https://cdn.test/v.mp4", type: "video" }],
    zernio_post_ids: { instagram: "zp1" }, published_at: null,
  } as never as Parameters<typeof import("./approve").syncScheduledCore>[1];
  const noDb = new Proxy({}, { get: () => { throw new Error("não devia acessar o banco"); } }) as never;

  it("sem post no Zernio, já publicada, horário passado ou nada relevante mudou: segue o salvar normal", async () => {
    const { syncScheduledCore } = await import("./approve");
    expect(await syncScheduledCore(noDb, { ...before, zernio_post_ids: {} }, before, space, "k", NOW)).toEqual({ status: "skip" });
    expect(await syncScheduledCore(noDb, { ...before, published_at: "2026-12-12T00:00:00Z" }, before, space, "k", NOW)).toEqual({ status: "skip" });
    expect(await syncScheduledCore(noDb, { ...before, scheduled_at: "2026-12-12T10:00:00Z" }, before, space, "k", NOW)).toEqual({ status: "skip" });
    expect(await syncScheduledCore(noDb, before, { ...before, notes: "só nota" } as never, space, "k", NOW)).toEqual({ status: "skip" });
  });

  it("bloqueia sem chave, com plataforma trocada ou payload inválido (antes de subir arquivo)", async () => {
    const { syncScheduledCore } = await import("./approve");
    expect(await syncScheduledCore(noDb, before, { ...before, caption: "b" }, space, undefined, NOW)).toMatchObject({ status: "block", message: expect.stringMatching(/ZERNIO_API_KEY/) });
    expect(await syncScheduledCore(noDb, before, { ...before, platforms: ["instagram", "youtube"] }, space, "k", NOW)).toMatchObject({ status: "block", message: expect.stringMatching(/plataformas/) });
    expect(await syncScheduledCore(noDb, before, { ...before, scheduled_at: "2026-12-11T10:00:00Z" }, space, "k", NOW)).toMatchObject({ status: "block", message: expect.stringMatching(/já passou/) });
  });

  it("atualiza cada post com PUT, reaproveitando a mídia já enviada ao Zernio (sem novo upload)", async () => {
    const { syncScheduledCore } = await import("./approve");
    const db = {
      from: (t: string) => {
        if (t !== "piece_events") throw new Error(t);
        const q = { select: () => q, eq: () => q, order: async () => ({ data: [{ data: { urls: { "storage://rush/v.mp4": "https://media.zernio.com/v.mp4" } } }] }) };
        return q;
      },
      storage: { from: () => { throw new Error("não devia assinar nada"); } },
    } as never;
    const calls: [string, RequestInit][] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      calls.push([url, init]);
      return Response.json({ post: { _id: "zp1" } });
    }));
    const stored = { ...before, media: [{ url: "storage://rush/v.mp4", type: "video" }] };
    const r = await syncScheduledCore(db, stored, { ...stored, caption: "nova", mode: "trial" }, space, "k", NOW);
    vi.unstubAllGlobals();
    expect(r).toMatchObject({ status: "done", ok: true, events: [{ kind: "zernio_updated", data: { platform: "instagram", post_id: "zp1", fields: ["caption", "mode"] } }] });
    expect(calls).toHaveLength(1);
    expect(calls[0][0]).toBe("https://zernio.com/api/v1/posts/zp1");
    expect(JSON.parse(String(calls[0][1].body))).toMatchObject({
      content: "nova",
      mediaItems: [{ type: "video", url: "https://media.zernio.com/v.mp4" }],
      platforms: [{ platform: "instagram", accountId: "ig", platformSpecificData: { trialParams: { graduationStrategy: "MANUAL" } } }],
    });
  });
});
