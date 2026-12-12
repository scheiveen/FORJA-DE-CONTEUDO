import { describe, expect, it } from "vitest";
import { isApproved, urgentLabel } from "./avisos";

const NOW = new Date("2026-12-12T20:00:00Z");
const at = (min: number) => new Date(NOW.getTime() + min * 60000).toISOString();
const p = (min: number, extra = {}) => ({ stage: "Aguardando aprovação", platforms: ["instagram"], scheduled_at: at(min), approved_at: null, published_at: null, zernio_post_ids: {}, ...extra });

describe("avisos", () => {
  it("aprovada: approved_at, publicada, etapa Agendado/Publicado ou post no Zernio em todas as plataformas", () => {
    expect(isApproved(p(10))).toBe(false);
    expect(isApproved(p(10, { approved_at: at(-5) }))).toBe(true);
    expect(isApproved(p(10, { stage: "Agendado" }))).toBe(true);
    expect(isApproved(p(10, { platforms: ["instagram", "youtube"], zernio_post_ids: { instagram: "z1" } }))).toBe(false);
    expect(isApproved(p(10, { platforms: ["instagram", "youtube"], zernio_post_ids: { instagram: "z1", youtube: "z2" } }))).toBe(true);
  });

  it("selo só para não aprovada com horário em menos de 2h (ou já passado)", () => {
    expect(urgentLabel(p(45), NOW)).toBe("sai em 45 min");
    expect(urgentLabel(p(80), NOW)).toBe("sai em 1h20");
    expect(urgentLabel(p(119.5), NOW)).toBe("sai em 2h00");
    expect(urgentLabel(p(120), NOW)).toBeNull();
    expect(urgentLabel(p(-10), NOW)).toBe("horário passou");
    expect(urgentLabel(p(30, { stage: "Agendado" }), NOW)).toBeNull();
    expect(urgentLabel({ ...p(30), scheduled_at: null }, NOW)).toBeNull();
  });
});
