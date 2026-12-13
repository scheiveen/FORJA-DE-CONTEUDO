"use client";

import Link from "next/link";
import { MORE_ITEMS, NavIcon } from "@/components/bottom-nav";
import { NotificacoesBotao } from "@/components/tempo-real";
import { PageHeader } from "@/components/ui";

/** Celular: o que não cabe nos 5 itens do menu inferior. */
export default function MaisPage() {
  return (
    <main>
      <PageHeader title="Mais" />
      <ul className="space-y-2 px-4 py-4">
        {MORE_ITEMS.map((it) => (
          <li key={it.href}>
            <Link href={it.href} className="glass flex min-h-14 items-center gap-3 px-4 text-[15px] font-semibold">
              <span className="text-accent-300">
                <NavIcon name={it.icon} size={22} />
              </span>
              {it.label}
            </Link>
          </li>
        ))}
      </ul>
      <div className="px-4">
        <NotificacoesBotao />
      </div>
    </main>
  );
}
