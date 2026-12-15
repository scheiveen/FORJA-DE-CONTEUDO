// Tela Hoje: regras sem I/O.

export const PASSOS = ["Peguei", "Roteiro", "Render", "Revisão", "Pronto"] as const;

/** Etapa da peça (ou pedido sem peça) → índice em PASSOS. */
export function passoDe(stage: string | null): number {
  switch (stage) {
    case "Roteiro":
      return 1;
    case "Produção":
      return 2;
    case "Revisão":
      return 3;
    case "Aguardando aprovação":
    case "Aprovado":
    case "Agendado":
    case "Publicado":
      return 4;
    default:
      return 0; // Pauta, pedido sem peça
  }
}

/** "Copy 8 · Execução 7" a partir das medidas do revisor; null se não veio nenhuma. */
export function notasCopyExec(medidas: { nota_copy?: number; nota_execucao?: number } | null | undefined): string | null {
  const n = (v: number) => String(v).replace(".", ",");
  const parts = [medidas?.nota_copy !== undefined && `Copy ${n(medidas.nota_copy)}`, medidas?.nota_execucao !== undefined && `Execução ${n(medidas.nota_execucao)}`].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}
