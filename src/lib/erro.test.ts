import { describe, expect, it } from "vitest";
import { isChunkError, reloadOnce } from "./erro";

describe("isChunkError", () => {
  it("reconhece erro de versão velha", () => {
    expect(isChunkError(Object.assign(new Error("Loading chunk 12 failed."), { name: "ChunkLoadError" }))).toBe(true);
    expect(isChunkError(new TypeError("Failed to fetch dynamically imported module: https://x/a.js"))).toBe(true);
    expect(isChunkError(new TypeError("Importing a module script failed."))).toBe(true);
    expect(isChunkError(new Error('Failed to find Server Action "abc".'))).toBe(true);
  });
  it("ignora outros erros e valores que não são Error", () => {
    expect(isChunkError(new TypeError("Cannot read properties of null (reading 'length')"))).toBe(false);
    expect(isChunkError("Loading chunk 1 failed")).toBe(false);
    expect(isChunkError(null)).toBe(false);
  });
});

describe("reloadOnce", () => {
  it("recarrega uma vez a cada 30 s", () => {
    const m = new Map<string, string>();
    const s = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    expect(reloadOnce(s, 100_000)).toBe(true);
    expect(reloadOnce(s, 110_000)).toBe(false);
    expect(reloadOnce(s, 140_000)).toBe(true);
  });
});
