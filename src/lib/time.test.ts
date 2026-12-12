import { describe, expect, it } from "vitest";
import { addDays, dayRange, hourLabel, localNaiveToUtc, toLocalNaive } from "./time";
import { inferMediaType, parseMedia, resolveMedia } from "./media";

const SP = "America/Sao_Paulo";

describe("time", () => {
  it("converte instante ↔ hora local sem fuso", () => {
    expect(toLocalNaive(new Date("2026-12-12T22:30:00Z"), SP)).toBe("2026-12-12T19:30:00");
    expect(localNaiveToUtc("2026-12-12T19:30", SP).toISOString()).toBe("2026-12-12T22:30:00.000Z");
    expect(localNaiveToUtc("2026-07-01T09:00", "Europe/Lisbon").toISOString()).toBe("2026-07-01T08:00:00.000Z");
  });

  it("hoje / amanhã / semana no fuso do espaço", () => {
    const now = new Date("2026-12-13T01:00:00Z"); // ainda 12/12 22h em SP
    expect(dayRange("hoje", SP, now)).toEqual({ from: new Date("2026-12-12T03:00:00Z"), to: new Date("2026-12-13T03:00:00Z") });
    expect(dayRange("amanha", SP, now).from.toISOString()).toBe("2026-12-13T03:00:00.000Z");
    expect(dayRange("semana", SP, now).to.toISOString()).toBe("2026-12-19T03:00:00.000Z");
  });

  it("addDays atravessa mês", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
  });

  it("hourLabel", () => {
    expect(hourLabel("2026-12-12T21:00:00Z", SP)).toBe("18:00");
  });
});

describe("media", () => {
  it("normaliza lista e infere tipo", () => {
    expect(parseMedia(["https://a/x.mp4", { url: "storage://p/1.jpg" }, { url: "" }, 3])).toEqual([
      { url: "https://a/x.mp4", type: "video" },
      { url: "storage://p/1.jpg", type: "image" },
    ]);
    expect(inferMediaType("https://a/b.MOV?token=1")).toBe("video");
  });

  it("troca storage:// por signed URL mantendo a ordem", async () => {
    const out = await resolveMedia(parseMedia(["storage://a/1.jpg", "https://ext/2.jpg"]), async (p) => `https://signed/${p}`);
    expect(out.map((m) => m.url)).toEqual(["https://signed/a/1.jpg", "https://ext/2.jpg"]);
  });
});
