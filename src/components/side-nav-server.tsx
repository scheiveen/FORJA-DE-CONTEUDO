import { cache } from "react";
import { STAGE_SCRIPT, STAGE_WAITING } from "@/lib/pieces";
import { createClient } from "@/lib/supabase/server";
import { espacos } from "@/lib/espaco-ativo";
import { ativoId } from "@/lib/espaco-ativo";
import { BottomNav } from "./bottom-nav";
import { FabPedido } from "./fab-pedido";
import { EspacoSwitcher } from "./espaco-switcher";
import { SideNav } from "./side-nav";

// uma consulta por requisição para os dois menus: espaços, pedidos esperando o Erick, alertas, respostas novas do Hermes e ideias novas do Radar
const navData = cache(async () => {
  const db = await createClient();
  const sid = await ativoId();
  const [{ todos, ativo, logo }, { count }, { count: alerts }, { count: chat }, { count: radar }, { count: aprovar }, { data: auth }] = await Promise.all([
    espacos(),
    db.from("requests").select("id", { count: "exact", head: true }).eq("workspace_id", sid).eq("status", "aguardando_erick"),
    db.from("alerts").select("id", { count: "exact", head: true }).eq("workspace_id", sid).is("resolvido_em", null),
    db.from("chat_messages").select("id", { count: "exact", head: true }).eq("workspace_id", sid).eq("autor", "hermes").eq("lida_pelo_erick", false),
    db.from("radar_ideas").select("id", { count: "exact", head: true }).eq("workspace_id", sid).eq("status", "nova"),
    // Hoje: peças esperando aprovação e roteiros esperando o Erick
    db.from("pieces").select("id", { count: "exact", head: true }).eq("space_id", sid).or(`stage.eq."${STAGE_WAITING}",and(stage.eq.${STAGE_SCRIPT},plano.not.is.null,adjustment_requested_at.is.null)`),
    db.auth.getUser(),
  ]);
  const email = auth.user?.email ?? "";
  const nome = email.split("@")[0];
  const user = nome ? nome.charAt(0).toUpperCase() + nome.slice(1) : null;
  const lite = (s: (typeof todos)[number]) => ({ id: s.id, name: s.name, logo: logo(s.id) });
  return { spaces: ativo ? [{ id: ativo.id, slug: ativo.slug, name: ativo.name, timezone: ativo.timezone }] : [], todos: todos.map(lite), ativo: ativo ? lite(ativo) : null, user, badges: { "/": aprovar ?? 0, "/pedidos": count ?? 0, "/alertas": alerts ?? 0, "/hermes": chat ?? 0, "/radar": radar ?? 0 } };
});

export async function SideNavWithSpaces() {
  const { todos, ativo, badges, user } = await navData();
  return <SideNav espacos={todos} ativo={ativo} badges={badges} user={user} />;
}

/** Celular: o seletor de espaço fica no topo da tela (no desktop ele está na barra lateral, abaixo da logo). */
export async function EspacoTopoMobile() {
  const { todos, ativo } = await navData();
  return (
    <div className="relative z-30 px-4 pt-3 lg:hidden">
      <EspacoSwitcher espacos={todos} ativo={ativo} />
    </div>
  );
}

export async function BottomNavWithBadges() {
  const { badges } = await navData();
  // no celular a Hoje já mostra o que aprovar no corpo
  return <BottomNav badges={{ ...badges, "/": 0 }} />;
}

export async function FabPedidoWithSpaces() {
  const { spaces } = await navData();
  return spaces.length ? <FabPedido spaces={spaces} /> : null;
}
