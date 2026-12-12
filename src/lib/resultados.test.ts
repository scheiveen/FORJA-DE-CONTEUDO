import { describe, expect, it } from "vitest";
import { categoryOf, median, parsePeriod, summarize, totalViews } from "./resultados";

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
});
