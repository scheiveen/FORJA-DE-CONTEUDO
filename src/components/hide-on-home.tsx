"use client";

import { usePathname } from "next/navigation";

/** Faixas do topo que a tela Hoje já mostra no corpo. */
export function HideOnHome({ children }: { children: React.ReactNode }) {
  return usePathname() === "/" ? null : children;
}
