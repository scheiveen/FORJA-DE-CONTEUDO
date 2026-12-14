import { describe, expect, it } from "vitest";
import { computeAlerts, computeReviewLate, diffAlerts, fetchHealth, fetchPosts, type HealthAccount, type ZernioListPost } from "./saude";

// fixtures no formato das respostas do Zernio (GET /v1/accounts/health e GET /v1/posts)
const health: HealthAccount[] = [
  { accountId: "ig1", platform: "instagram", username: "rush", status: "error", canPost: false, needsReconnect: true, issues: ["Token expired"] },
  { accountId: "yt1", platform: "youtube", username: "rushyt", status: "healthy", canPost: true, needsReconnect: false, issues: [] },
  { accountId: "outra", platform: "instagram", status: "error", needsReconnect: true },
];
const now = new Date("2026-12-13T15:00:00Z");
const failed: ZernioListPost[] = [
  {
    _id: "pf1",
    status: "failed",
    updatedAt: "2026-12-13T10:00:00Z",
    content: "Novo preço do GPT",
    platforms: [{ platform: "instagram", accountId: { _id: "ig1" }, status: "failed", errorMessage: "Media too large" }],
  },
  { _id: "pf-velho", status: "failed", updatedAt: "2026-12-11T10:00:00Z", platforms: [{ platform: "instagram", accountId: "ig1", status: "failed" }] },
  { _id: "pf-alheio", status: "failed", updatedAt: "2026-12-13T10:00:00Z", platforms: [{ platform: "instagram", accountId: "outra", status: "failed" }] },
];
const scheduled: ZernioListPost[] = [
  { _id: "ps-atrasado", status: "scheduled", scheduledFor: "2026-12-13T14:30:00Z", platforms: [{ platform: "youtube", accountId: "yt1", status: "pending" }] },
  { _id: "ps-10min", status: "scheduled", scheduledFor: "2026-12-13T14:50:00Z", platforms: [{ platform: "youtube", accountId: "yt1", status: "pending" }] },
  { _id: "ps-futuro", status: "scheduled", scheduledFor: "2026-12-13T18:00:00Z", platforms: [{ platform: "instagram", accountId: "ig1", status: "pending" }] },
];
const spaces = [{ id: "s1", name: "Rush", instagram: "ig1", youtube: "yt1" }];

describe("computeAlerts", () => {
  const all = computeAlerts({ spaces, health, failed, scheduled, pieceByPost: new Map([["pf1", "piece-1"]]), now });
  it("conta com token vencido vira conta_desconectada; conta de fora é ignorada", () => {
    expect(all.filter((a) => a.tipo === "conta_desconectada")).toEqual([
      { workspace_id: "s1", tipo: "conta_desconectada", referencia: "ig1", piece_id: null, mensagem: "Instagram de Rush (@rush): Token expired." },
    ]);
  });
  it("post failed das últimas 24h, ligado à peça", () => {
    const f = all.filter((a) => a.tipo === "post_falhou");
    expect(f.map((a) => a.referencia)).toEqual(["pf1"]);
    expect(f[0].piece_id).toBe("piece-1");
    expect(f[0].mensagem).toContain("Media too large");
  });
  it("scheduled só vira atrasado depois de 15 min", () => {
    const l = all.filter((a) => a.tipo === "post_atrasado");
    expect(l.map((a) => a.referencia)).toEqual(["ps-atrasado"]);
    expect(l[0].mensagem).toContain("Atrasado 30 min no YouTube");
  });
  it("conta que some do Zernio também alerta", () => {
    expect(computeAlerts({ spaces, health: [], failed: [], scheduled: [], pieceByPost: new Map(), now }).map((a) => a.mensagem)).toEqual([
      "Instagram de Rush: não aparece mais no Zernio.",
      "YouTube de Rush: não aparece mais no Zernio.",
    ]);
  });
});

describe("diffAlerts", () => {
  const cur = [{ workspace_id: "s1", tipo: "post_falhou" as const, referencia: "pf1", piece_id: null, mensagem: "x" }];
  it("não duplica alerta aberto e resolve o que sumiu", () => {
    const open = [
      { id: "a1", workspace_id: "s1", tipo: "post_falhou", referencia: "pf1" },
      { id: "a2", workspace_id: "s1", tipo: "post_atrasado", referencia: "ps-x" },
    ];
    expect(diffAlerts(open, cur, new Set(["post_falhou", "post_atrasado", "conta_desconectada"]))).toEqual({ toOpen: [], toResolve: ["a2"] });
  });
  it("não resolve tipo cuja checagem falhou e abre o novo uma vez só", () => {
    const open = [{ id: "a2", workspace_id: "s1", tipo: "post_atrasado", referencia: "ps-x" }];
    expect(diffAlerts(open, [...cur, ...cur], new Set(["post_falhou"]))).toEqual({ toOpen: cur, toResolve: [] });
  });
});

describe("chamadas ao Zernio", () => {
  it("usa /accounts/health e /posts com status e datas", async () => {
    const urls: string[] = [];
    const f = (async (url: string, init?: RequestInit) => {
      urls.push(url);
      expect((init!.headers as Record<string, string>).Authorization).toBe("Bearer k");
      return Response.json(url.includes("/accounts/health") ? { summary: {}, accounts: health } : { posts: failed, pagination: {} });
    }) as typeof fetch;
    expect(await fetchHealth("k", f)).toHaveLength(3);
    expect(await fetchPosts("failed", now, "k", f)).toHaveLength(3);
    await fetchPosts("scheduled", now, "k", f);
    expect(urls[0]).toBe("https://zernio.com/api/v1/accounts/health");
    const q1 = new URL(urls[1]).searchParams;
    expect([q1.get("status"), q1.get("updatedSince")]).toEqual(["failed", "2026-12-12T15:00:00.000Z"]);
    const q2 = new URL(urls[2]).searchParams;
    expect([q2.get("status"), q2.get("toDate")]).toEqual(["scheduled", "2026-12-13T15:00:00.000Z"]);
  });
  it("erro HTTP vira exceção (a rota não resolve alertas desse tipo)", async () => {
    const f = (async () => new Response("x", { status: 500 })) as unknown as typeof fetch;
    await expect(fetchHealth("k", f)).rejects.toThrow(/500/);
  });
});

describe("revisão atrasada", () => {
  const now = new Date("2026-12-14T20:00:00Z");
  const base = { id: "p1", space_id: "s1", title: "Agente na madrugada", codigo: "RE07", stage: "Revisão", scheduled_at: "2026-12-14T20:40:00Z", published_at: null, adjustment_requested_at: null, adjustment_source: null, timezone: "America/Sao_Paulo" };
  it("abre para peça em Revisão a menos de 60 min, com referência peça@horário", () => {
    const [a] = computeReviewLate([base], now);
    expect(a).toMatchObject({ tipo: "revisao_atrasada", workspace_id: "s1", piece_id: "p1", referencia: "p1@2026-12-14T20:40:00Z" });
    expect(a.mensagem).toContain("17:40");
    expect(a.mensagem).toContain("40 min");
  });
  it("vale para Produção só com ajuste do revisor", () => {
    expect(computeReviewLate([{ ...base, stage: "Produção", adjustment_requested_at: "x", adjustment_source: "revisor" }], now)).toHaveLength(1);
    expect(computeReviewLate([{ ...base, stage: "Produção", adjustment_requested_at: "x", adjustment_source: "erick" }], now)).toHaveLength(0);
    expect(computeReviewLate([{ ...base, stage: "Produção" }], now)).toHaveLength(0);
  });
  it("ignora longe do horário, publicada ou sem horário", () => {
    expect(computeReviewLate([{ ...base, scheduled_at: "2026-12-14T21:00:00Z" }], now)).toHaveLength(0);
    expect(computeReviewLate([{ ...base, published_at: "x" }], now)).toHaveLength(0);
    expect(computeReviewLate([{ ...base, scheduled_at: null }], now)).toHaveLength(0);
  });
  it("horário já passado continua aberto", () => {
    expect(computeReviewLate([{ ...base, scheduled_at: "2026-12-14T19:30:00Z" }], now)[0].mensagem).toContain("já passou");
  });
});
