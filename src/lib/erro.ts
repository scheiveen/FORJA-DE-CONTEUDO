/** Erro de versão velha: a aba ficou aberta durante um deploy e pede arquivos ou actions que não existem mais. */
export function isChunkError(error: unknown) {
  if (!(error instanceof Error)) return false;
  return error.name === "ChunkLoadError" || /Loading (CSS )?chunk|dynamically imported module|Importing a module script failed|Failed to find Server Action/i.test(error.message);
}

/** Recarrega uma vez; se já recarregou há menos de 30 s, não entra em loop. */
export function reloadOnce(storage: Pick<Storage, "getItem" | "setItem">, now = Date.now()) {
  const last = Number(storage.getItem("forja:reload") ?? 0);
  if (now - last < 30_000) return false;
  storage.setItem("forja:reload", String(now));
  return true;
}
