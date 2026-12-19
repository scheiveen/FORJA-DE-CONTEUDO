import { describe, expect, it } from "vitest";
import { parseMarkdown } from "./markdown";
import { briefingFromIdeia, parseIdeiasQuery, parseRadarInput, pedidoFromDestaque, pedidoFromRelatorio, tipoFromFormato } from "./radar";

const base = { tipo: "concorrentes", periodo_inicio: "2026-12-07", periodo_fim: "2026-12-13", titulo: "Semana 50" };

describe("parseRadarInput", () => {
  it("aceita o relatório completo e normaliza destaques e ideias", () => {
    const r = parseRadarInput({
      ...base,
      workspace: "rush",
      resumo_md: "## Resumo",
      destaques: [{ perfil: "@x", formato: "reel", tema: "IA", curtidas: 10, comentarios: "3", views: 100, url: "https://instagram.com/p/1" }],
      ideias: [{ titulo: "Ideia A", formato: "carrossel", recomendada: true, origem_url: "https://instagram.com/p/1" }, { titulo: "Ideia B" }],
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.workspace).toBe("rush");
    expect(r.value.destaques[0]).toEqual({ perfil: "@x", formato: "reel", tema: "IA", curtidas: 10, comentarios: null, views: 100, url: "https://instagram.com/p/1" });
    expect(r.value.ideias.map((i) => i.recomendada)).toEqual([true, false]);
    expect(r.value.ideias[1]).toMatchObject({ formato: "", origem_url: null, cena: "" });
  });

  it("recusa tipo, datas, título e URLs inválidos", () => {
    expect(parseRadarInput({ ...base, tipo: "outro" }).ok).toBe(false);
    expect(parseRadarInput({ ...base, periodo_inicio: "2026-02-30" }).ok).toBe(false);
    expect(parseRadarInput({ ...base, periodo_fim: "2026-12-01" }).ok).toBe(false);
    expect(parseRadarInput({ ...base, titulo: "  " }).ok).toBe(false);
    expect(parseRadarInput({ ...base, destaques: [{ url: "javascript:alert(1)" }] }).ok).toBe(false);
    expect(parseRadarInput({ ...base, ideias: [{ titulo: "x", origem_url: "ftp://a" }] }).ok).toBe(false);
    expect(parseRadarInput({ ...base, ideias: [{ formato: "reel" }] }).ok).toBe(false);
    expect(parseRadarInput({ ...base, ideias: "x" }).ok).toBe(false);
  });
});

describe("parseIdeiasQuery", () => {
  it("usa 30 dias por padrão e aceita vários status", () => {
    expect(parseIdeiasQuery(new URLSearchParams("status=descartada"))).toEqual({ ok: true, value: { status: ["descartada"], dias: 30 } });
    expect(parseIdeiasQuery(new URLSearchParams("status=virou_pedido,descartada&dias=7"))).toEqual({ ok: true, value: { status: ["virou_pedido", "descartada"], dias: 7 } });
  });
  it("recusa status e dias inválidos", () => {
    expect(parseIdeiasQuery(new URLSearchParams("status=lixo")).ok).toBe(false);
    expect(parseIdeiasQuery(new URLSearchParams("dias=0")).ok).toBe(false);
    expect(parseIdeiasQuery(new URLSearchParams("dias=abc")).ok).toBe(false);
  });
});

describe("ideia → pedido", () => {
  it("mapeia o formato para o tipo do pedido", () => {
    expect(tipoFromFormato("Carrossel 5 slides")).toBe("carrossel");
    expect(tipoFromFormato("Post imagem única")).toBe("post");
    expect(tipoFromFormato("Reel")).toBe("reel_noticia");
    expect(tipoFromFormato("vídeo 3D")).toBe("3d");
    expect(tipoFromFormato("React")).toBe("react");
    expect(tipoFromFormato("legenda")).toBe("copy");
    expect(tipoFromFormato("")).toBe("outro");
  });
  it("monta o briefing com título, cena, o que falta definir e a origem", () => {
    expect(briefingFromIdeia({ titulo: "T", cena: "C", falta_definir: "F", origem_url: "https://a.b" })).toBe("T\n\nCena:\nC\n\nFalta definir:\nF\n\nOrigem: https://a.b");
    expect(briefingFromIdeia({ titulo: "T", cena: "", falta_definir: "", origem_url: null })).toBe("T");
  });
});

describe("qualquer coisa do Radar vira pedido", () => {
  const d = { perfil: "@rival", formato: "Carrossel", tema: "5 erros de IA", curtidas: 1200, comentarios: 40, views: null, url: "https://instagram.com/p/x" };
  it("destaque → pedido com o post de referência", () => {
    expect(pedidoFromDestaque(d, "Semana 50")).toEqual({
      tipo: "carrossel",
      titulo: "5 erros de IA",
      briefing: "Fazer a nossa versão deste post que se destacou no Radar (“Semana 50”):\n\n@rival · Carrossel · 5 erros de IA (1.200 curtidas, 40 comentários)\n\nPost: https://instagram.com/p/x",
      links: "https://instagram.com/p/x",
    });
    expect(pedidoFromDestaque({ ...d, tema: "", url: null }, "S").titulo).toBe("Post de @rival");
  });
  it("relatório inteiro → pedido com resumo e destaques", () => {
    const p = pedidoFromRelatorio({ titulo: "Semana 50", resumo_md: "## Resumo\nCarrossel em alta", destaques: [d, { ...d, url: null }] });
    expect(p.titulo).toBe("Semana 50");
    expect(p.tipo).toBe("outro");
    expect(p.briefing).toContain("## Resumo\nCarrossel em alta");
    expect(p.briefing).toContain("- @rival · Carrossel · 5 erros de IA (1.200 curtidas, 40 comentários) https://instagram.com/p/x");
    expect(p.links).toBe("https://instagram.com/p/x");
  });
});

describe("parseMarkdown", () => {
  it("lê títulos, listas, parágrafos e marcações na linha", () => {
    const b = parseMarkdown("## Resumo\nLinha **forte** e *leve*\ncontinua\n\n- um [link](https://x.y)\n- `dois`\n1. a\n2. b");
    expect(b).toEqual([
      { t: "h", level: 2, c: [{ t: "text", v: "Resumo" }] },
      { t: "p", c: [{ t: "text", v: "Linha " }, { t: "b", v: "forte" }, { t: "text", v: " e " }, { t: "i", v: "leve" }, { t: "text", v: " continua" }] },
      { t: "ul", items: [[{ t: "text", v: "um " }, { t: "a", v: "link", href: "https://x.y" }], [{ t: "code", v: "dois" }]] },
      { t: "ol", items: [[{ t: "text", v: "a" }], [{ t: "text", v: "b" }]] },
    ]);
  });
  it("não vira link com esquema perigoso", () => {
    expect(parseMarkdown("[x](javascript:alert(1))")).toEqual([{ t: "p", c: [{ t: "text", v: "[x](javascript:alert(1))" }] }]);
  });
});
