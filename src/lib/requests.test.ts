import { describe, expect, it } from "vitest";
import { addPieceId, normalizeRequestInput, parseStatusFilter, statusAfterErickReply } from "./requests";

const TZ = "America/Sao_Paulo";

describe("pedidos", () => {
  it("valida e normaliza o formulário", () => {
    const r = normalizeRequestInput(
      { tipo: "reel_noticia", titulo: "", briefing: "Notícia do GPT Astra\nfoco no preço", links: "https://a.com/x\n\nhttps://b.com", anexos: ["storage://rush/2026-12-13/ab-print.png"], horario_desejado: "2026-12-14T19:30", urgente: "on" },
      TZ,
    );
    expect(r).toEqual({
      ok: true,
      value: { tipo: "reel_noticia", titulo: "Notícia do GPT Astra", briefing: "Notícia do GPT Astra\nfoco no preço", links: ["https://a.com/x", "https://b.com"], anexos: ["storage://rush/2026-12-13/ab-print.png"], horario_desejado: "2026-12-14T22:30:00.000Z", prioridade: "urgente" },
    });
    expect(normalizeRequestInput({ tipo: "copy", briefing: "x" }, TZ)).toMatchObject({ ok: true, value: { prioridade: "normal", horario_desejado: null, links: [], anexos: [] } });
  });

  it("erros claros", () => {
    expect(normalizeRequestInput({ tipo: "video", briefing: "x" }, TZ)).toMatchObject({ ok: false, error: expect.stringMatching(/Tipo/) });
    expect(normalizeRequestInput({ tipo: "3d", briefing: "  " }, TZ)).toMatchObject({ ok: false, error: expect.stringMatching(/briefing/) });
    expect(normalizeRequestInput({ tipo: "3d", briefing: "x", links: "javascript:alert(1)" }, TZ)).toMatchObject({ ok: false, error: expect.stringMatching(/Link inválido/) });
    expect(normalizeRequestInput({ tipo: "3d", briefing: "x", anexos: ["https://x.com/a.png"] }, TZ)).toMatchObject({ ok: false, error: expect.stringMatching(/Anexo inválido/) });
    expect(normalizeRequestInput({ tipo: "3d", briefing: "x", anexos: ["storage://../segredo"] }, TZ)).toMatchObject({ ok: false });
    expect(normalizeRequestInput({ tipo: "3d", briefing: "x", horario_desejado: "amanhã" }, TZ)).toMatchObject({ ok: false, error: expect.stringMatching(/Horário/) });
  });

  it("filtro de status, resposta do Erick e vínculo de peças", () => {
    expect(parseStatusFilter("na_fila")).toEqual({ ok: true, value: ["na_fila"] });
    expect(parseStatusFilter("na_fila,em_producao")).toEqual({ ok: true, value: ["na_fila", "em_producao"] });
    expect(parseStatusFilter(null)).toEqual({ ok: true, value: [] });
    expect(parseStatusFilter("pronto")).toMatchObject({ ok: false });
    expect(statusAfterErickReply("aguardando_erick")).toBe("em_producao");
    expect(statusAfterErickReply("na_fila")).toBeNull();
    expect(addPieceId(["a"], "b")).toEqual(["a", "b"]);
    expect(addPieceId(["a"], "a")).toEqual(["a"]);
    expect(addPieceId(null, "a")).toEqual(["a"]);
  });
});
