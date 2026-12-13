"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { isActive, NAV_ITEMS, NavBadge, type NavBadges } from "./bottom-nav";

type SpaceLite = { slug: string; name: string };

function Side({ path, space, badges = {} }: { path: string | null; space: string | null; badges?: NavBadges }) {
  return (
    <aside className="fixed inset-y-0 left-0 z-20 hidden w-56 flex-col border-r border-stone-800 bg-stone-950 lg:flex">
      <div className="border-b border-stone-800 px-5 py-4">
        <Link href="/" className="text-xl font-bold tracking-tight text-orange-500">
          FORJA
        </Link>
        <p className="mt-2 text-[11px] uppercase tracking-wide text-stone-500">Espaço ativo</p>
        <p className="truncate text-sm font-medium text-stone-200">{space ?? "…"}</p>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 py-3">
        <ul className="space-y-1">
          {NAV_ITEMS.map((it) => {
            const on = isActive(it.href, path);
            return (
              <li key={it.href}>
                <Link
                  href={it.href}
                  aria-current={on ? "page" : undefined}
                  className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm ${on ? "bg-orange-500/15 font-semibold text-orange-300" : "text-stone-300 hover:bg-stone-900"}`}
                >
                  <span aria-hidden className="w-4 text-center">
                    {it.icon}
                  </span>
                  <span className="flex-1">{it.label}</span>
                  <NavBadge n={badges[it.href]} />
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </aside>
  );
}

/** Barra lateral do desktop (≥ 1024px). Espaço ativo = ?espaco= da página, ou o único espaço, ou "Todos". */
export function SideNav({ spaces, badges }: { spaces: SpaceLite[]; badges?: NavBadges }) {
  const path = usePathname();
  const slug = useSearchParams().get("espaco");
  const space = spaces.find((s) => s.slug === slug)?.name ?? (spaces.length === 1 ? spaces[0].name : "Todos os espaços");
  return <Side path={path} space={space} badges={badges} />;
}

export function SideNavStatic() {
  return <Side path={null} space={null} />;
}
