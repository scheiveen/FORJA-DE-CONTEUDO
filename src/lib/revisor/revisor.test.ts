import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { runReview } from "../review-flow";
import { decide, stageAfterReview } from "./decide";
import { GeminiReviewer } from "./gemini";
import { parseReview } from "./parse";
import { ReviewError, type Review, type Reviewer } from "./types";

const good: Review = { nota: 8.5, aprovado: true, problemas: [], sugestoes: [], resumo: "Pronta." };
const bad: Review = { nota: 5, aprovado: false, problemas: [{ tipo: "gancho", descricao: "Abre com logo parado até 0:03." }], sugestoes: ["Começar pelo número."], resumo: "Gancho fraco." };

describe("parseReview", () => {
  it("aceita o JSON do schema, com cerca de código e nota em string", () => {
    const r = parseReview('```json\n{"nota":"7,5","aprovado":false,"problemas":[{"tipo":"cta","descricao":"Pede link da bio"}, "solto"],"sugestoes":[" Trocar por pergunta ",""],"resumo":"ok"}\n```');
    expect(r).toEqual({
      nota: 7.5,
      aprovado: false,
      problemas: [
        { tipo: "cta", descricao: "Pede link da bio" },
        { tipo: "geral", descricao: "solto" },
      ],
      sugestoes: ["Trocar por pergunta"],
      resumo: "ok",
    });
  });
  it("recusa o que não é parecer", () => {
    expect(() => parseReview("Achei boa!")).toThrow(ReviewError);
    expect(() => parseReview('{"nota":11,"aprovado":true,"problemas":[],"sugestoes":[]}')).toThrow(/Nota inválida/);
    expect(() => parseReview('{"nota":8,"aprovado":"sim","problemas":[],"sugestoes":[]}')).toThrow(/aprovado/);
    expect(() => parseReview('{"nota":8,"aprovado":true,"problemas":"nenhum","sugestoes":[]}')).toThrow(/listas/);
  });
});

describe("decide / stageAfterReview", () => {
  it("passa só com aprovado e nota no mínimo", () => {
    expect(decide(good, 7).pass).toBe(true);
    expect(decide({ ...good, nota: 6.9 }, 7).pass).toBe(false);
    expect(decide({ ...good, aprovado: false }, 7).pass).toBe(false);
    expect(decide(bad, 7).note).toContain("- [gancho] Abre com logo parado até 0:03.");
  });
  it("só move peça antes da aprovação e sem post no Zernio", () => {
    expect(stageAfterReview("Revisão", true, false)).toBe("aguardando");
    expect(stageAfterReview("Revisão", false, false)).toBe("producao");
    expect(stageAfterReview("Aguardando aprovação", false, false)).toBe("producao");
    expect(stageAfterReview("Agendado", false, false)).toBeNull();
    expect(stageAfterReview("Revisão", false, true)).toBeNull();
  });
});

// banco falso: guarda o que foi gravado
function fakeDb(piece: Record<string, unknown>) {
  const writes: { table: string; op: string; payload: Record<string, unknown> }[] = [];
  const from = (table: string) => {
    let op = "select";
    let payload: Record<string, unknown> = {};
    const result = () => {
      if (op !== "select") writes.push({ table, op, payload });
      if (table === "pieces" && op === "select") return { data: piece };
      if (table === "piece_reviews" && op === "insert") return { data: { id: "rev-1" } };
      return { data: null };
    };
    const q = {
      select: () => q,
      eq: () => q,
      in: () => q,
      order: () => q,
      limit: () => q,
      insert: (p: Record<string, unknown>) => ((op = "insert"), (payload = p), q),
      update: (p: Record<string, unknown>) => ((op = "update"), (payload = p), q),
      maybeSingle: async () => result(),
      single: async () => result(),
      then: (ok: (v: unknown) => unknown) => Promise.resolve(result()).then(ok),
    };
    return q;
  };
  return { db: { from } as never, writes };
}

const piece = (o: Record<string, unknown> = {}) => ({
  id: "p1",
  title: "Reel preço",
  format: "reel",
  mode: "feed",
  caption: "Legenda",
  youtube_title: null,
  media: [{ url: "https://cdn.exemplo.com/v.mp4" }],
  cover_url: null,
  stage: "Revisão",
  zernio_post_ids: {},
  space: { stages: ["Pauta", "Revisão", "Produção", "Aguardando aprovação", "Agendado"], review_criteria: "- Gancho", review_min_score: 7 },
  ...o,
});
const mock = (review: Review | Error): Reviewer => ({
  provider: "mock",
  model: "mock-1",
  reviewPiece: async (input) => {
    expect(input.criteria).toBe("- Gancho");
    expect(input.media).toEqual([{ key: "https://cdn.exemplo.com/v.mp4", url: "https://cdn.exemplo.com/v.mp4", type: "video", role: "midia" }]);
    if (review instanceof Error) throw review;
    return { review, usage: { totalTokenCount: 10 }, files: {} };
  },
});
const stageWrites = (w: ReturnType<typeof fakeDb>["writes"]) => w.filter((x) => x.table === "pieces").map((x) => x.payload.stage);

describe("runReview (fluxo de etapas, provedor falso)", () => {
  it("nota boa: grava parecer e vai para Aguardando aprovação", async () => {
    const { db, writes } = fakeDb(piece());
    const r = await runReview(db, "p1", mock(good));
    expect(r.status).toBe("aprovado");
    expect(writes.find((w) => w.table === "piece_reviews")?.payload).toMatchObject({ status: "ok", nota: 8.5, aprovado: true, min_score: 7 });
    expect(stageWrites(writes)).toEqual(["Aguardando aprovação"]);
  });
  it("nota baixa: volta para Produção com os motivos como ajuste", async () => {
    const { db, writes } = fakeDb(piece());
    expect((await runReview(db, "p1", mock(bad))).status).toBe("reprovado");
    const upd = writes.find((w) => w.table === "pieces")!.payload;
    expect(upd.stage).toBe("Produção");
    expect(upd.adjustment_note).toContain("Gancho fraco.");
    expect(upd.adjustment_requested_at).toBeTruthy();
  });
  it("sem revisor: peça em Revisão passa direto", async () => {
    const { db, writes } = fakeDb(piece());
    expect((await runReview(db, "p1", null)).status).toBe("desligado");
    expect(stageWrites(writes)).toEqual(["Aguardando aprovação"]);
    expect(writes.some((w) => w.table === "piece_reviews")).toBe(false);
  });
  it("erro do provedor: grava o erro e não muda a etapa", async () => {
    const { db, writes } = fakeDb(piece());
    expect((await runReview(db, "p1", mock(new ReviewError("tempo esgotado")))).status).toBe("erro");
    expect(writes.find((w) => w.table === "piece_reviews")?.payload).toMatchObject({ status: "erro", erro: "tempo esgotado" });
    expect(stageWrites(writes)).toEqual([]);
  });
  it("fora de Revisão não roda sem force; com post no Zernio só registra", async () => {
    expect((await runReview(fakeDb(piece({ stage: "Produção" })).db, "p1", mock(good))).status).toBe("ignorado");
    const { db, writes } = fakeDb(piece({ stage: "Agendado", zernio_post_ids: { instagram: "z1" } }));
    expect((await runReview(db, "p1", mock(bad), { force: true })).status).toBe("reprovado");
    expect(stageWrites(writes)).toEqual([]);
  });
});

describe("GeminiReviewer (fetch falso)", () => {
  const answer = { candidates: [{ content: { parts: [{ text: JSON.stringify(good) }] } }], usageMetadata: { promptTokenCount: 6000, candidatesTokenCount: 300, totalTokenCount: 6300 } };
  const input = { title: "t", format: "reel", mode: "feed", caption: "c", youtubeTitle: null, criteria: "- x", minScore: 7 };

  it("vídeo: sobe pela File API, espera ACTIVE e manda fileData com schema", async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    let polls = 0;
    const f = (async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      if (url === "https://cdn/v.mp4") return new Response("bytes", { headers: { "content-length": "5", "content-type": "video/mp4" } });
      if (url.endsWith("/upload/v1beta/files")) return new Response("{}", { headers: { "x-goog-upload-url": "https://up/1" } });
      if (url === "https://up/1") return Response.json({ file: { name: "files/abc", uri: "https://g/files/abc", state: "PROCESSING" } });
      if (url.endsWith("/v1beta/files/abc")) return Response.json({ state: ++polls < 2 ? "PROCESSING" : "ACTIVE" });
      if (url.includes(":generateContent")) return Response.json(answer);
      throw new Error(url);
    }) as typeof fetch;
    const out = await new GeminiReviewer("k", "gemini-3.8-flash", f, 1).reviewPiece(
      { ...input, media: [{ key: "storage://rush/v.mp4", url: "https://cdn/v.mp4", type: "video", role: "midia" }] },
      { deadline: Date.now() + 5000 },
    );
    expect(out.review).toEqual(good);
    expect(out.usage.totalTokenCount).toBe(6300);
    expect(out.files["storage://rush/v.mp4"]).toMatchObject({ name: "files/abc", uri: "https://g/files/abc", mimeType: "video/mp4" });
    const gen = calls.find((c) => c.url.includes(":generateContent"))!;
    expect(gen.url).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent");
    const body = JSON.parse(String(gen.init!.body));
    expect(body.generationConfig).toMatchObject({ responseMimeType: "application/json" });
    expect(body.generationConfig.responseJsonSchema.required).toContain("nota");
    expect(body.contents[0].parts).toContainEqual({ fileData: { mimeType: "video/mp4", fileUri: "https://g/files/abc" } });
    expect((gen.init!.headers as Record<string, string>)["x-goog-api-key"]).toBe("k");
  });

  it("reaproveita arquivo já enviado e manda imagem pequena inline", async () => {
    const urls: string[] = [];
    const f = (async (url: string) => {
      urls.push(url);
      if (url === "https://cdn/s1.png") return new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/png" } });
      if (url.includes(":generateContent")) return Response.json(answer);
      throw new Error(`não devia chamar ${url}`);
    }) as typeof fetch;
    const files = { "storage://v.mp4": { name: "files/x", uri: "https://g/files/x", mimeType: "video/mp4", expiresAt: new Date(Date.now() + 40 * 3600e3).toISOString() } };
    const media = [
      { key: "storage://v.mp4", url: "https://cdn/v.mp4", type: "video" as const, role: "midia" as const },
      { key: "https://cdn/s1.png", url: "https://cdn/s1.png", type: "image" as const, role: "midia" as const },
    ];
    await new GeminiReviewer("k", "m", f).reviewPiece({ ...input, media }, { deadline: Date.now() + 5000, files });
    expect(urls).toEqual(["https://cdn/s1.png", "https://generativelanguage.googleapis.com/v1beta/models/m:generateContent"]);
  });

  it("erro do Gemini vira ReviewError", async () => {
    const f = (async () => Response.json({ error: { message: "quota" } }, { status: 429 })) as unknown as typeof fetch;
    await expect(new GeminiReviewer("k", "m", f).reviewPiece({ ...input, media: [] }, { deadline: Date.now() + 5000 })).rejects.toThrow(/429: quota/);
  });
});
