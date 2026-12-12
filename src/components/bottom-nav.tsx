"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export const NAV_ITEMS = [
  { href: "/", label: "Fila", icon: "▶" },
  { href: "/semana", label: "Semana", icon: "▤" },
  { href: "/ajustes", label: "Ajustes", icon: "✎" },
  { href: "/pecas", label: "Peças", icon: "▦" },
  { href: "/resultados", label: "Resultados", icon: "▲" },
  { href: "/espacos", label: "Espaços", icon: "◎" },
];

export function isActive(href: string, path: string | null) {
  return path !== null && (href === "/" ? path === "/" : path.startsWith(href));
}

function Nav({ active }: { active: string | null }) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 border-t lg:hidden border-stone-800 bg-stone-950/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <ul className="mx-auto grid max-w-2xl grid-cols-6">
        {NAV_ITEMS.map((it) => {
          const on = isActive(it.href, active);
          return (
            <li key={it.href}>
              <Link href={it.href} className={`flex flex-col items-center gap-0.5 py-2.5 text-[11px] ${on ? "text-orange-400" : "text-stone-400"}`}>
                <span aria-hidden className="text-base leading-none">
                  {it.icon}
                </span>
                {it.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function BottomNav() {
  return <Nav active={usePathname()} />;
}

export function BottomNavStatic() {
  return <Nav active={null} />;
}
