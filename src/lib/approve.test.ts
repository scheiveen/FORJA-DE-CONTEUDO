import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

/** Banco de mentira: devolve a peça no select e guarda updates/eventos. */
function fakeDb(piece: Record<string, unknown>) {
  const writes: { table: string; op: string; value: Record<string, unknown> }[] = [];
  const db = {
    from: (table: string) => {
      const q = {
        select: () => q,
        eq: () => q,
        order: async () => ({ data: [] }),
        maybeSingle: async () => ({ data: { ...piece, space: { id: "s1", timezone: "America/Sao_Paulo", stages: ["Aguardando aprovação", "Aprovado", "Agendado"], zernio_instagram_account_id: "ig", zernio_youtube_account_id: "yt" } }, error: null }),
        update: (value: Record<string, unknown>) => (writes.push({ table, op: "update", value }), { eq: async () => ({ error: null }) }),
        insert: async (value: Record<string, unknown>) => (writes.push({ table, op: "insert", value }), { error: null }),
      };
      return q;
    },
    storage: { from: () => ({ createSignedUrls: async () => ({ data: [] }) }) },
  };
  return { db: db as never, writes, updates: () => writes.filter((w) => w.table === "pieces").map((w) => w.value) };
}

const base = {
  id: "p1", space_id: "s1", title: "T", format: "reel", mode: "feed", platforms: ["instagram"], caption: "a", youtube_title: null, stage: "Aguardando aprovação",
  scheduled_at: null, cover_url: null, media: [{ url: "https://cdn.test/v.mp4", type: "video" }], zernio_post_ids: {}, published_at: null, approved_at: null,
};
const FUTURE = new Date(Date.now() + 3 * 86400e3).toISOString();

function stubZernio() {
  const calls: Record<string, unknown>[] = [];
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
    calls.push(JSON.parse(String(init.body)));
    return Response.json({ post: { _id: "zp1", status: "scheduled" } });
  }));
  return calls;
}

describe("approvePieceCore", () => {
  it("peça com horário e sem ZERNIO_API_KEY: erro claro, nada gravado", async () => {
    const { approvePieceCore } = await import("./approve");
    const f = fakeDb({ ...base, scheduled_at: FUTURE });
    const r = await approvePieceCore(f.db, "p1", undefined);
    expect(r).toMatchObject({ ok: false, message: "ZERNIO_API_KEY não está configurada no servidor. Nada foi enviado ao Zernio." });
    expect(f.writes).toEqual([]);
  });

  it("peça sem horário: só vai para Aprovado, sem chamar o Zernio (nem precisa da chave)", async () => {
    const { approvePieceCore } = await import("./approve");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const f = fakeDb(base);
    const r = await approvePieceCore(f.db, "p1", undefined);
    vi.unstubAllGlobals();
    expect(r).toEqual({ ok: true, message: "Aprovada. Falta escolher o horário para agendar." });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(f.updates()).toEqual([{ stage: "Aprovado", approved_at: expect.any(String), adjustment_requested_at: null }]);
  });

  it("peça com horário continua como antes: cria o post e vai para Agendado", async () => {
    const { approvePieceCore } = await import("./approve");
    const calls = stubZernio();
    const f = fakeDb({ ...base, scheduled_at: FUTURE });
    const r = await approvePieceCore(f.db, "p1", "k");
    vi.unstubAllGlobals();
    expect(r).toEqual({ ok: true, message: "Agendada no Zernio (instagram)." });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ scheduledFor: expect.any(String), timezone: "America/Sao_Paulo" });
    expect(f.updates()[0]).toMatchObject({ stage: "Agendado", zernio_post_ids: { instagram: "zp1" } });
  });
});

describe("schedulePieceCore", () => {
  const approved = { ...base, stage: "Aprovado", approved_at: "2026-12-10T12:00:00Z" };

  it("só agenda peça em Aprovado; sem horário nem agora é 400; sem chave é 503", async () => {
    const { schedulePieceCore } = await import("./approve");
    expect(await schedulePieceCore(fakeDb(base).db, "p1", { agora: true }, "k")).toMatchObject({ ok: false, status: 409 });
    expect(await schedulePieceCore(fakeDb(approved).db, "p1", {}, "k")).toMatchObject({ ok: false, status: 400 });
    expect(await schedulePieceCore(fakeDb(approved).db, "p1", { scheduled_at: "2020-01-01T10:00" }, "k")).toMatchObject({ ok: false, status: 400, message: expect.stringMatching(/já passou/) });
    const f = fakeDb(approved);
    expect(await schedulePieceCore(f.db, "p1", { agora: true }, undefined)).toMatchObject({ ok: false, status: 503 });
    expect(f.writes).toEqual([]);
  });

  it("com scheduled_at: cria o post nesse horário, grava o horário e vai para Agendado (mantém approved_at)", async () => {
    const { schedulePieceCore } = await import("./approve");
    const calls = stubZernio();
    const f = fakeDb(approved);
    const r = await schedulePieceCore(f.db, "p1", { scheduled_at: FUTURE }, "k", "hermes");
    vi.unstubAllGlobals();
    expect(r).toEqual({ ok: true, message: "Agendada no Zernio (instagram)." });
    expect(calls[0]).toMatchObject({ scheduledFor: expect.any(String) });
    expect(calls[0]).not.toHaveProperty("publishNow");
    expect(f.updates()).toEqual([{ zernio_post_ids: { instagram: "zp1" }, scheduled_at: FUTURE, stage: "Agendado", approved_at: "2026-12-10T12:00:00Z", adjustment_requested_at: null }]);
    const events = f.writes.filter((w) => w.table === "piece_events").map((w) => w.value);
    expect(events.map((e) => e.kind)).toEqual(["zernio_scheduled"]); // sem segundo "approved"
    expect(events[0].actor).toBe("hermes");
  });

  it("agora: true manda publishNow, sem scheduledFor", async () => {
    const { schedulePieceCore } = await import("./approve");
    const calls = stubZernio();
    const f = fakeDb(approved);
    const r = await schedulePieceCore(f.db, "p1", { agora: true }, "k");
    vi.unstubAllGlobals();
    expect(r).toEqual({ ok: true, message: "Enviada ao Zernio para postar agora (instagram)." });
    expect(calls[0]).toMatchObject({ publishNow: true });
    expect(calls[0]).not.toHaveProperty("scheduledFor");
    expect(f.updates()[0]).toMatchObject({ stage: "Agendado", scheduled_at: expect.any(String) });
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
