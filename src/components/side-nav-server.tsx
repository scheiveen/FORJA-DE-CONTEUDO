import { cache } from "react";
import { getSpaces } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { BottomNav } from "./bottom-nav";
import { SideNav } from "./side-nav";

// uma consulta por requisição para os dois menus: espaços e pedidos esperando o Erick
const navData = cache(async () => {
  const db = await createClient();
  const [spaces, { count }, { count: alerts }] = await Promise.all([
    getSpaces(db),
    db.from("requests").select("id", { count: "exact", head: true }).eq("status", "aguardando_erick"),
    db.from("alerts").select("id", { count: "exact", head: true }).is("resolvido_em", null),
  ]);
  return { spaces: spaces.map(({ slug, name }) => ({ slug, name })), badges: { "/pedidos": count ?? 0, "/alertas": alerts ?? 0 } };
});

export async function SideNavWithSpaces() {
  const { spaces, badges } = await navData();
  return <SideNav spaces={spaces} badges={badges} />;
}

export async function BottomNavWithBadges() {
  const { badges } = await navData();
  return <BottomNav badges={badges} />;
}
