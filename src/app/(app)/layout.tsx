import { Suspense } from "react";
import { AlertasBar } from "@/components/alertas";
import { AvisosBar, AvisosBarSkeleton } from "@/components/avisos-bar";
import { BottomNavStatic } from "@/components/bottom-nav";
import { SideNavStatic } from "@/components/side-nav";
import { TempoReal } from "@/components/tempo-real";
import { BottomNavWithBadges, FabPedidoWithSpaces, SideNavWithSpaces } from "@/components/side-nav-server";
import { HideOnHome } from "@/components/hide-on-home";

// < 1024px: menu inferior; ≥ 1024px: barra lateral fixa e conteúdo até 1200px, centralizado
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh lg:pl-[256px]">
      <TempoReal />
      <Suspense fallback={<SideNavStatic />}>
        <SideNavWithSpaces />
      </Suspense>
      <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col md:max-w-none lg:max-w-[1200px]">
        <Suspense>
          <AlertasBar />
        </Suspense>
        <Suspense fallback={<AvisosBarSkeleton />}>
          <HideOnHome>
            <AvisosBar />
          </HideOnHome>
        </Suspense>
        {/* espaço para o menu inferior e o botão + Pedido */}
        <div className="flex-1 pb-44 lg:pb-28">{children}</div>
      </div>
      <Suspense fallback={<BottomNavStatic />}>
        <BottomNavWithBadges />
      </Suspense>
      <Suspense>
        <FabPedidoWithSpaces />
      </Suspense>
    </div>
  );
}
