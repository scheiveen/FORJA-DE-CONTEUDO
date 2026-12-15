import { describe, expect, it } from "vitest";
import { categoryOf, latestReadings, leituraLabel, leituraPendente, median, parseOrigem, parsePeriod, summarize, testeVsFeed, totalViews, videoKeysOf } from "./resultados";

const NOW = new Date("2026-12-12T12:00:00Z");
const ago = (d: number) => new Date(NOW.getTime() - d * 24 * 3600e3).toISOString();
const p = (id: string, format: string, mode: string, d: number, ...views: (number | null)[]) => ({ id, format, mode, when: ago(d), metrics: views.map((v) => ({ views: v })) });

describe("resultados", () => {
  it("categoria, mediana, período e soma das plataformas", () => {
    expect([categoryOf("reel", "feed"), categoryOf("reel", "trial"), categoryOf("carrossel", "feed"), categoryOf("short", "trial"), categoryOf("story", "feed")]).toEqual(["reel", "teste", "carrossel", "short", null]);
    expect(median([])).toBeNull();
    expect(median([5, 1, 3])).toBe(3);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect([parsePeriod("14"), parsePeriod("30"), parsePeriod("9"), parsePeriod(undefined)]).toEqual([14, 30, 7, 7]);
    expect(totalViews({ metrics: [{ views: 100 }, { views: 20 }] })).toBe(120);
    expect(totalViews({ metrics: [{ views: null }] })).toBeNull();
    expect(totalViews({ metrics: [] })).toBeNull();
  });

  it("ranking do período por views, mediana por categoria e destaque acima de 2×", () => {
    const list = [
      p("r1", "reel", "feed", 1, 1000, 200), // 1200 (IG + YT)
      p("r2", "reel", "feed", 2, 400),
      p("r3", "reel", "feed", 3, 500),
      p("r4", "reel", "feed", 6, 5000), // > 2× a mediana (850)
      p("t1", "reel", "trial", 2, 300),
      p("c1", "carrossel", "feed", 4, 900), // sozinho na categoria: não destaca
      p("sem", "short", "feed", 1), // sem métrica: fora do ranking
      p("velho", "reel", "feed", 10, 99999), // fora dos 7 dias
    ];
    const r = summarize(list, 7, NOW);
    expect(r.inPeriod.map((x) => x.id)).not.toContain("velho");
    expect(r.ranking.map((x) => [x.piece.id, x.views])).toEqual([
      ["r4", 5000],
      ["r1", 1200],
      ["c1", 900],
      ["r3", 500],
      ["r2", 400],
      ["t1", 300],
    ]);
    expect(r.medians.reel).toEqual({ median: 850, count: 4 });
    expect(r.medians.teste).toEqual({ median: 300, count: 1 });
    expect(r.medians.short).toEqual({ median: null, count: 0 });
    expect(r.ranking.filter((x) => x.highlight).map((x) => x.piece.id)).toEqual(["r4"]);
    expect(r.ranking.find((x) => x.piece.id === "c1")?.ratio).toBeNull();
    expect(summarize(list, 30, NOW).ranking[0].piece.id).toBe("velho");
  });

  it("post entra nas medianas; selo vermelho abaixo de metade da mediana e verde a partir de 2×", () => {
    expect(categoryOf("post", "feed")).toBe("post");
    const r = summarize([p("a", "post", "feed", 1, 1000), p("b", "post", "feed", 2, 1000), p("c", "post", "feed", 3, 400), p("d", "post", "feed", 3, 2000)], 7, NOW);
    expect(r.medians.post).toEqual({ median: 1000, count: 4 });
    expect(r.ranking.filter((x) => x.low).map((x) => x.piece.id)).toEqual(["c"]);
    expect(r.ranking.filter((x) => x.highlight).map((x) => x.piece.id)).toEqual(["d"]);
    expect(r.semMetricas).toEqual([]);
    expect(summarize([p("x", "reel", "feed", 1)], 7, NOW).semMetricas.map((x) => x.id)).toEqual(["x"]);
    expect([parseOrigem("zernio"), parseOrigem("forja"), parseOrigem("outra"), parseOrigem(undefined)]).toEqual(["zernio", "forja", null, null]);
  });

  it("leituras: 48h entre 48h e 7 dias, 7d a partir de 7 dias, uma vez cada; a tela usa a mais recente", () => {
    const h = 3600e3;
    expect(leituraPendente(47 * h, [])).toBeNull();
    expect(leituraPendente(50 * h, [])).toBe("48h");
    expect(leituraPendente(50 * h, ["48h"])).toBeNull();
    expect(leituraPendente(8 * 24 * h, ["48h"])).toBe("7d");
    expect(leituraPendente(20 * 24 * h, [])).toBe("7d"); // post antigo importado: só a de 7d
    expect(leituraPendente(8 * 24 * h, ["48h", "7d"])).toBeNull();
    const rows = [
      { platform: "instagram", leitura: "48h", lido_em: "2026-12-03T12:00:00Z", views: 100 },
      { platform: "instagram", leitura: "7d", lido_em: "2026-12-08T12:00:00Z", views: 300 },
      { platform: "youtube", leitura: "48h", lido_em: "2026-12-03T12:00:00Z", views: 20 },
    ];
    const latest = latestReadings(rows);
    expect(latest.map((m) => [m.platform, m.leitura, m.views])).toEqual([["instagram", "7d", 300], ["youtube", "48h", 20]]);
    expect(leituraLabel(latest)).toBe("48h"); // o YouTube ainda não tem a de 7d
    expect(leituraLabel([rows[1]])).toBe("7d");
    expect(leituraLabel([])).toBeNull();
  });

  it("Teste × Feed: mesmo vídeo (URL ou legenda igual) publicado nos dois modos", () => {
    const v = (id: string, mode: string, views: number, url: string, caption: string) => ({ ...p(id, "reel", mode, 1, views), videoKeys: videoKeysOf([{ url, type: "video" }], caption) });
    const pares = testeVsFeed([
      v("t1", "trial", 300, "https://cdn.test/a.mp4?token=1", "Legenda do vídeo A com mais de vinte letras"),
      v("f1", "feed", 1200, "https://cdn.test/a.mp4", "outra legenda bem diferente da primeira"),
      v("t2", "trial", 80, "https://media.zernio.com/x1.mp4", "Onde a IA se paga, antes de comprar faz a conta"),
      v("f2", "feed", 50, "https://media.zernio.com/x2.mp4", "onde a IA se paga,  antes de comprar faz a conta"),
      v("so-feed", "feed", 999, "https://cdn.test/z.mp4", "Vídeo que só saiu no feed, sem teste nenhum"),
    ]);
    expect(pares.map((x) => [x.teste.piece.id, x.teste.views, x.feed.piece.id, x.feed.views])).toEqual([
      ["t1", 300, "f1", 1200],
      ["t2", 80, "f2", 50],
    ]);
    expect(videoKeysOf([], "curta")).toEqual([]);
  });
});
