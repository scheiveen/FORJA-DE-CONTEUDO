"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export const NAV_ITEMS = [
  { href: "/", label: "Fila", icon: "▶" },
  { href: "/semana", label: "Semana", icon: "▤" },
  { href: "/pedidos", label: "Pedidos", icon: "✉" },
  { href: "/ajustes", label: "Ajustes", icon: "✎" },
  { href: "/pecas", label: "Peças", icon: "▦" },
  { href: "/resultados", label: "Resultados", icon: "▲" },
  { href: "/alertas", label: "Alertas", icon: "!" },
  { href: "/espacos", label: "Espaços", icon: "◎" },
];

export type NavBadges = Record<string, number>;

/** Bolinha com a contagem (ex.: pedidos aguardando o Erick). */
export function NavBadge({ n }: { n: number | undefined }) {
  if (!n) return null;
  return (
    <span className="min-w-4 rounded-full bg-orange-500 px-1 text-center text-[10px] font-bold leading-4 text-stone-950" aria-label={`${n} aguardando você`}>
      {n > 99 ? "99+" : n}
    </span>
  );
}

export function isActive(href: string, path: string | null) {
  return path !== null && (href === "/" ? path === "/" : path.startsWith(href));
}

function Nav({ active, badges = {} }: { active: string | null; badges?: NavBadges }) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 border-t lg:hidden border-stone-800 bg-stone-950/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <ul className="mx-auto grid max-w-2xl grid-cols-8">
        {NAV_ITEMS.map((it) => {
          const on = isActive(it.href, active);
          return (
            <li key={it.href}>
              <Link href={it.href} className={`flex min-h-11 flex-col items-center gap-0.5 px-0.5 py-2.5 text-[10px] ${on ? "text-orange-400" : "text-stone-400"}`}>
                <span className="relative text-base leading-none">
                  <span aria-hidden>{it.icon}</span>
                  <span className="absolute -right-3 -top-1.5">
                    <NavBadge n={badges[it.href]} />
                  </span>
                </span>
                <span className="max-w-full truncate">{it.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function BottomNav({ badges }: { badges?: NavBadges }) {
  return <Nav active={usePathname()} badges={badges} />;
}

export function BottomNavStatic() {
  return <Nav active={null} />;
}
