import { describe, expect, it } from "vitest";
import { DEFAULT_STAGES, mediaFromLines, normalizePieceInput, pickStage, slugify, stagesFromText } from "./pieces";

const opts = { partial: false, timezone: "America/Sao_Paulo", stages: DEFAULT_STAGES };

describe("normalizePieceInput", () => {
  it("aceita o corpo do Hermes e converte hora local do espaço", () => {
    const r = normalizePieceInput(
      {
        title: " Astra ",
        format: "reel",
        platforms: ["instagram", "youtube"],
        mode: "trial",
        scheduled_at: "2026-12-12T19:30",
        media: ["https://cdn/x.mp4"],
        cover_url: "storage://rush/capa.jpg",
        stage: "Aguardando aprovação",
      },
      opts,
    );
    expect(r).toEqual({
      ok: true,
      value: {
        title: "Astra",
        format: "reel",
        platforms: ["instagram", "youtube"],
        mode: "trial",
        scheduled_at: "2026-12-12T22:30:00.000Z",
        media: [{ url: "https://cdn/x.mp4", type: "video" }],
        cover_url: "storage://rush/capa.jpg",
        stage: "Aguardando aprovação",
      },
    });
  });

  it("aceita ISO com fuso", () => {
    const r = normalizePieceInput({ scheduled_at: "2026-12-12T19:30:00-03:00" }, { ...opts, partial: true });
    expect(r).toEqual({ ok: true, value: { scheduled_at: "2026-12-12T22:30:00.000Z" } });
  });

  it("recusa valores inválidos", () => {
    expect(normalizePieceInput({}, opts)).toEqual({ ok: false, error: "title é obrigatório" });
    expect(normalizePieceInput({ title: "x", format: "live" }, opts).ok).toBe(false);
    expect(normalizePieceInput({ title: "x", platforms: ["tiktok"] }, opts).ok).toBe(false);
    expect(normalizePieceInput({ title: "x", media: ["http://inseguro/x.mp4"] }, opts).ok).toBe(false);
    expect(normalizePieceInput({ title: "x", stage: "Inventada" }, opts).ok).toBe(false);
    expect(normalizePieceInput({ title: "x", scheduled_at: "amanhã" }, opts).ok).toBe(false);
  });
});

describe("helpers", () => {
  it("mediaFromLines, slugify, stagesFromText, pickStage", () => {
    expect(mediaFromLines("https://a/1.jpg\n\n storage://b/2.mp4 ")).toEqual([
      { url: "https://a/1.jpg", type: "image" },
      { url: "storage://b/2.mp4", type: "video" },
    ]);
    expect(slugify("Ação Rápida 2!")).toBe("acao-rapida-2");
    expect(stagesFromText("A\nB, A\n")).toEqual(["A", "B"]);
    expect(stagesFromText("  ")).toEqual(DEFAULT_STAGES);
    expect(pickStage(["Ideia", "Feito"], "Produção")).toBe("Ideia");
  });

  it("material (3d/react) só na criação", () => {
    expect(normalizePieceInput({ title: "x", material: "3d" }, opts)).toMatchObject({ ok: true, value: { material: "3d" } });
    expect(normalizePieceInput({ title: "x", material: "" }, opts)).toEqual({ ok: true, value: { title: "x" } });
    expect(normalizePieceInput({ title: "x", material: "video" }, opts).ok).toBe(false);
    expect(normalizePieceInput({ material: "react" }, { ...opts, partial: true })).toEqual({ ok: true, value: {} });
  });
});
