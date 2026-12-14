// Versões da peça: cada envio do Hermes que muda mídia, legenda ou capa vira v1, v2, v3… Só referências (nada é apagado do Storage).

export type Snapshot = { media: unknown; cover_url: string | null; caption: string };
export type VersionRow = Snapshot & { n: number; message: string | null };

// jsonb devolve as chaves em outra ordem: compara com as chaves ordenadas
const canon = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(canon) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, canon(x)])) : v;
const same = (a: unknown, b: unknown) => JSON.stringify(canon(a ?? null)) === JSON.stringify(canon(b ?? null));

/** O envio mudou mídia, legenda ou capa? Campo ausente no envio (atualização parcial) não conta. */
export function changesContent(before: Snapshot, sent: Partial<Snapshot>) {
  return ("media" in sent && sent.media !== undefined && !same(sent.media, before.media)) || ("caption" in sent && sent.caption !== undefined && sent.caption !== before.caption) || ("cover_url" in sent && sent.cover_url !== undefined && (sent.cover_url ?? null) !== (before.cover_url ?? null));
}

/**
 * Linhas a gravar. Criação: v1 com o conteúdo (se tiver algum). Atualização que muda conteúdo: a próxima versão;
 * peça de antes do histórico (lastN = 0) ganha antes a v1 com o que ela tinha.
 */
export function versionRows(o: { before: Snapshot | null; after: Snapshot; sent: Partial<Snapshot>; lastN: number; message: string | null }): VersionRow[] {
  const hasContent = (s: Snapshot) => (Array.isArray(s.media) && s.media.length > 0) || !!s.caption || !!s.cover_url;
  // before/after costumam ser a linha inteira da peça: grava só o conteúdo
  const pick = (s: Snapshot): Snapshot => ({ media: s.media, cover_url: s.cover_url ?? null, caption: s.caption ?? "" });
  if (!o.before) return hasContent(o.after) ? [{ ...pick(o.after), n: 1, message: o.message }] : [];
  if (!changesContent(o.before, o.sent)) return [];
  const rows: VersionRow[] = [];
  let n = o.lastN;
  if (n === 0 && hasContent(o.before)) rows.push({ ...pick(o.before), n: ++n, message: null });
  rows.push({ ...pick(o.after), n: ++n, message: o.message });
  return rows;
}
