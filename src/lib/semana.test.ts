import { describe, expect, it } from "vitest";
import { igConflicts, weekGrid, weekRange, weekStart, type WeekPiece } from "./semana";

const TZ = "America/Sao_Paulo";
const p = (id: string, at: string, extra: Partial<WeekPiece> = {}): WeekPiece => ({
  id, codigo: "RE01", title: id, stage: "Pauta", format: "reel", mode: "feed", platforms: ["instagram"], scheduled_at: at, spaceName: "Rush", igAccount: "ig-rush", adjustment: false, urgent: null, ...extra,
});

describe("semana", () => {
  it("começa hoje no fuso ou no dia pedido; 7 dias com intervalo UTC", () => {
    expect(weekStart(undefined, TZ, new Date("2026-12-13T01:00:00Z"))).toBe("2026-12-12"); // 22h de sábado em SP
    expect(weekStart("2026-12-20", TZ, new Date())).toBe("2026-12-20");
    expect(weekStart("lixo", TZ, new Date("2026-12-12T12:00:00Z"))).toBe("2026-12-12");
    const r = weekRange("2026-12-12", TZ);
    expect(r.days).toEqual(["2026-12-12", "2026-12-13", "2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"]);
    expect(r.from.toISOString()).toBe("2026-12-12T03:00:00.000Z");
    expect(r.to.toISOString()).toBe("2026-12-19T03:00:00.000Z");
  });

  it("grade só com as horas que têm peça, no fuso, e ignora fora da semana", () => {
    const g = weekGrid([p("b", "2026-12-12T22:30:00Z"), p("a", "2026-12-12T22:00:00Z"), p("c", "2026-12-14T12:00:00Z"), p("fora", "2026-12-30T12:00:00Z")], weekRange("2026-12-12", TZ).days, TZ);
    expect(g.hours).toEqual(["09", "19"]);
    expect(g.cells.get("2026-12-12|19")?.map((x) => x.id)).toEqual(["a", "b"]);
    expect(g.byDay.get("2026-12-14")?.map((x) => x.id)).toEqual(["c"]);
    expect([...g.byDay.values()].flat()).toHaveLength(3);
  });

  it("alerta: mesmo Instagram a menos de 1h; YouTube, outra conta ou 1h exata não contam", () => {
    const list = [
      p("a", "2026-12-12T22:00:00Z"),
      p("b", "2026-12-12T22:59:00Z"),
      p("c", "2026-12-12T23:59:00Z"), // 1h exata depois de b
      p("yt", "2026-12-12T22:10:00Z", { platforms: ["youtube"] }),
      p("outra", "2026-12-12T22:20:00Z", { igAccount: "ig-outra" }),
    ];
    const r = igConflicts(list);
    expect(r.pairs.map(([x, y]) => `${x.id}-${y.id}`)).toEqual(["a-b"]);
    expect([...r.ids].sort()).toEqual(["a", "b"]);
  });
});
