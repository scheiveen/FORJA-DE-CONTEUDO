import { cache } from "react";
import { getSpaces } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { BottomNav } from "./bottom-nav";
import { FabPedido } from "./fab-pedido";
import { SideNav } from "./side-nav";

// uma consulta por requisição para os dois menus: espaços, pedidos esperando o Erick, alertas, respostas novas do Hermes e ideias novas do Radar
const navData = cache(async () => {
  const db = await createClient();
  const [spaces, { count }, { count: alerts }, { count: chat }, { count: radar }] = await Promise.all([
    getSpaces(db),
    db.from("requests").select("id", { count: "exact", head: true }).eq("status", "aguardando_erick"),
    db.from("alerts").select("id", { count: "exact", head: true }).is("resolvido_em", null),
    db.from("chat_messages").select("id", { count: "exact", head: true }).eq("autor", "hermes").eq("lida_pelo_erick", false),
    db.from("radar_ideas").select("id", { count: "exact", head: true }).eq("status", "nova"),
  ]);
  return { spaces: spaces.map(({ id, slug, name, timezone }) => ({ id, slug, name, timezone })), badges: { "/pedidos": count ?? 0, "/alertas": alerts ?? 0, "/hermes": chat ?? 0, "/radar": radar ?? 0 } };
});

export async function SideNavWithSpaces() {
  const { spaces, badges } = await navData();
  return <SideNav spaces={spaces} badges={badges} />;
}

export async function BottomNavWithBadges() {
  const { badges } = await navData();
  return <BottomNav badges={badges} />;
}

export async function FabPedidoWithSpaces() {
  const { spaces } = await navData();
  return spaces.length ? <FabPedido spaces={spaces} /> : null;
}
