import { describe, expect, it } from "vitest";
import { esperandoHermes, parseChatInput, parseIds } from "./chat";

const ID = "6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f";

describe("chat", () => {
  it("valida a mensagem", () => {
    expect(parseChatInput({ texto: "  oi  ", piece_id: "", request_id: null })).toEqual({ ok: true, value: { texto: "oi", piece_id: null, request_id: null, anexos: [] } });
    expect(parseChatInput({ texto: "x", piece_id: ID, anexos: ["storage://rush/a.png"] })).toEqual({
      ok: true,
      value: { texto: "x", piece_id: ID, request_id: null, anexos: ["storage://rush/a.png"] },
    });
    expect(parseChatInput({ texto: " " })).toEqual({ ok: false, error: "texto é obrigatório" });
    expect(parseChatInput({ texto: "x", piece_id: "abc" })).toEqual({ ok: false, error: "piece_id inválido" });
    expect(parseChatInput({ texto: "x", request_id: 3 })).toEqual({ ok: false, error: "request_id inválido" });
    expect(parseChatInput({ texto: "x", anexos: ["https://a.com/x.png"] })).toEqual({ ok: false, error: "anexos devem ser storage://" });
  });

  it("valida ids", () => {
    expect(parseIds({ ids: [ID, ID] })).toEqual({ ok: true, value: [ID] });
    expect(parseIds({ ids: [] }).ok).toBe(false);
    expect(parseIds({ ids: ["x"] }).ok).toBe(false);
    expect(parseIds(null).ok).toBe(false);
  });

  it("sabe quando o Hermes ainda vai responder", () => {
    expect(esperandoHermes([])).toBe(false);
    expect(esperandoHermes([{ autor: "erick", lida_pelo_hermes: false }])).toBe(true);
    expect(esperandoHermes([{ autor: "erick", lida_pelo_hermes: true }])).toBe(false);
    expect(
      esperandoHermes([
        { autor: "erick", lida_pelo_hermes: false },
        { autor: "hermes", lida_pelo_hermes: false },
      ]),
    ).toBe(false);
  });
});
