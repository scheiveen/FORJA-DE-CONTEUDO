// O que mudou no painel desde a última consulta. Sem I/O.

export type Evento = { id: string; titulo: string; corpo: string; url: string };

type In = {
  pieceAt: string | null;
  requestAt: string | null;
  aguardando: { id: string; codigo?: string; title: string; updated_at: string }[];
  roteiros?: { id: string; codigo?: string; title: string; updated_at: string }[]; // em Roteiro, com plano, esperando o Erick
  pedidos: { id: string; titulo: string; updated_at: string }[];
  alertas: { id: string; mensagem: string }[];
  chat: { id: string; autor: string; texto: string; lida_pelo_hermes: boolean; lida_pelo_erick: boolean }[]; // mais recentes primeiro
};

/** versao: muda quando a tela precisa recarregar. eventos: id estável por acontecimento (o navegador notifica cada id uma vez). */
export function novidades(d: In): { versao: string; eventos: Evento[] } {
  const eventos: Evento[] = [
    ...(d.roteiros ?? []).map((p) => ({ id: `roteiro:${p.id}:${p.updated_at}`, titulo: "Roteiro para aprovar", corpo: p.codigo ? `${p.codigo} · ${p.title}` : p.title, url: `/pecas/${p.id}` })),
    ...d.aguardando.map((p) => ({ id: `aprovar:${p.id}:${p.updated_at}`, titulo: "Peça aguardando aprovação", corpo: p.codigo ? `${p.codigo} · ${p.title}` : p.title, url: `/pecas/${p.id}` })),
    ...d.pedidos.map((r) => ({ id: `pedido:${r.id}:${r.updated_at}`, titulo: "Pedido esperando você", corpo: r.titulo, url: `/pedidos/${r.id}` })),
    ...d.alertas.map((a) => ({ id: `alerta:${a.id}`, titulo: "Alerta de publicação", corpo: a.mensagem, url: "/alertas" })),
    ...d.chat.filter((m) => m.autor === "hermes" && !m.lida_pelo_erick).map((m) => ({ id: `chat:${m.id}`, titulo: "Hermes respondeu", corpo: m.texto.slice(0, 140), url: "/hermes" })),
  ];
  const chat = d.chat.map((m) => `${m.id}${m.lida_pelo_hermes ? "h" : ""}${m.lida_pelo_erick ? "e" : ""}`).join(",");
  const versao = [d.pieceAt, d.requestAt, d.alertas.map((a) => a.id).join(","), chat].join("|");
  return { versao, eventos };
}

/** Eventos ainda não vistos. Na primeira consulta (vistos = null) nada é notificado: só marca o que já existia. */
export function novosEventos(eventos: Evento[], vistos: Set<string> | null) {
  return vistos ? eventos.filter((e) => !vistos.has(e.id)) : [];
}
