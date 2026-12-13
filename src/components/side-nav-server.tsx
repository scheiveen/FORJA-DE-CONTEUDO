import { cache } from "react";
import { getSpaces } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { BottomNav } from "./bottom-nav";
import { SideNav } from "./side-nav";

// uma consulta por requisição para os dois menus: espaços, pedidos esperando o Erick, alertas e respostas novas do Hermes
const navData = cache(async () => {
  const db = await createClient();
  const [spaces, { count }, { count: alerts }, { count: chat }] = await Promise.all([
    getSpaces(db),
    db.from("requests").select("id", { count: "exact", head: true }).eq("status", "aguardando_erick"),
    db.from("alerts").select("id", { count: "exact", head: true }).is("resolvido_em", null),
    db.from("chat_messages").select("id", { count: "exact", head: true }).eq("autor", "hermes").eq("lida_pelo_erick", false),
  ]);
  return { spaces: spaces.map(({ slug, name }) => ({ slug, name })), badges: { "/pedidos": count ?? 0, "/alertas": alerts ?? 0, "/hermes": chat ?? 0 } };
});

export async function SideNavWithSpaces() {
  const { spaces, badges } = await navData();
  return <SideNav spaces={spaces} badges={badges} />;
}

export async function BottomNavWithBadges() {
  const { badges } = await navData();
  return <BottomNav badges={badges} />;
}
