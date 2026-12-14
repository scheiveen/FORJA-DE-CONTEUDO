import { describe, expect, it } from "vitest";
import { changesContent, versionRows } from "./versions";

const v1 = { media: [{ url: "storage://rush/a.mp4", type: "video" }], cover_url: null, caption: "Legenda" };

describe("versões da peça", () => {
  it("criação com conteúdo grava v1", () => {
    expect(versionRows({ before: null, after: v1, sent: v1, lastN: 0, message: "primeira" })).toEqual([{ ...v1, n: 1, message: "primeira" }]);
    expect(versionRows({ before: null, after: { media: [], cover_url: null, caption: "" }, sent: {}, lastN: 0, message: null })).toEqual([]);
  });
  it("mudança de mídia, legenda ou capa grava a próxima versão", () => {
    const after = { ...v1, caption: "Nova" };
    expect(versionRows({ before: v1, after, sent: { caption: "Nova" }, lastN: 1, message: "gancho" })).toEqual([{ ...after, n: 2, message: "gancho" }]);
  });
  it("peça de antes do histórico ganha a v1 com o que tinha", () => {
    const after = { ...v1, cover_url: "https://x/c.jpg" };
    expect(versionRows({ before: v1, after, sent: { cover_url: "https://x/c.jpg" }, lastN: 0, message: "capa" }).map((r) => [r.n, r.cover_url, r.message])).toEqual([
      [1, null, null],
      [2, "https://x/c.jpg", "capa"],
    ]);
  });
  it("grava só mídia, capa e legenda mesmo recebendo a linha inteira da peça", () => {
    const row = { ...v1, id: "p1", title: "T", stage: "Revisão" };
    expect(Object.keys(versionRows({ before: null, after: row, sent: v1, lastN: 0, message: null })[0]).sort()).toEqual(["caption", "cover_url", "media", "message", "n"]);
  });
  it("mesmo conteúdo (chaves em outra ordem, como o jsonb devolve) ou campo não enviado não vira versão", () => {
    expect(changesContent(v1, { media: [{ type: "video", url: "storage://rush/a.mp4" }] })).toBe(false);
    expect(changesContent(v1, {})).toBe(false);
    expect(versionRows({ before: v1, after: v1, sent: { caption: "Legenda" }, lastN: 3, message: "x" })).toEqual([]);
  });
});
