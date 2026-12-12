import { getSpaces } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { SideNav } from "./side-nav";

export async function SideNavWithSpaces() {
  const spaces = await getSpaces(await createClient());
  return <SideNav spaces={spaces.map(({ slug, name }) => ({ slug, name }))} />;
}
