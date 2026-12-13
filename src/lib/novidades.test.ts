import { describe, expect, it } from "vitest";
import { novidades, novosEventos } from "./novidades";

const base = { pieceAt: "2026-12-13T10:00:00Z", requestAt: null, aguardando: [], pedidos: [], alertas: [], chat: [] };

describe("novidades", () => {
  it("versao muda quando uma etapa ou o chat muda", () => {
    const a = novidades(base).versao;
    expect(novidades({ ...base, pieceAt: "2026-12-13T10:05:00Z" }).versao).not.toBe(a);
    const msg = { id: "m1", autor: "erick", texto: "oi", lida_pelo_hermes: false, lida_pelo_erick: false };
    const b = novidades({ ...base, chat: [msg] }).versao;
    expect(b).not.toBe(a);
    expect(novidades({ ...base, chat: [{ ...msg, lida_pelo_hermes: true }] }).versao).not.toBe(b);
    expect(novidades(base).versao).toBe(a);
  });

  it("gera eventos e notifica só os novos", () => {
    const { eventos } = novidades({
      ...base,
      aguardando: [{ id: "p1", codigo: "RE07", title: "Reel GPT", updated_at: "t1" }],
      alertas: [{ id: "a1", mensagem: "Conta do TikTok desconectada" }],
      chat: [
        { id: "m2", autor: "hermes", texto: "Pronto", lida_pelo_hermes: false, lida_pelo_erick: false },
        { id: "m1", autor: "erick", texto: "oi", lida_pelo_hermes: true, lida_pelo_erick: false },
      ],
    });
    expect(eventos.map((e) => e.id)).toEqual(["aprovar:p1:t1", "alerta:a1", "chat:m2"]);
    expect(eventos[0]).toMatchObject({ corpo: "RE07 · Reel GPT", url: "/pecas/p1" });
    expect(novosEventos(eventos, null)).toEqual([]);
    expect(novosEventos(eventos, new Set(["aprovar:p1:t1", "alerta:a1"])).map((e) => e.id)).toEqual(["chat:m2"]);
  });
});
