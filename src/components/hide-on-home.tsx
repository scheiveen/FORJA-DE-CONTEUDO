"use client";

import { usePathname } from "next/navigation";

/** Some na tela Hoje, que já mostra isso no corpo. keepDesktop: no desktop fica (barra superior com busca e Novo pedido). */
export function HideOnHome({ children, keepDesktop = false }: { children: React.ReactNode; keepDesktop?: boolean }) {
  if (usePathname() !== "/") return children;
  return keepDesktop ? <div className="hidden lg:block">{children}</div> : null;
}
