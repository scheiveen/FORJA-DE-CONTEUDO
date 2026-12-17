import { Suspense } from "react";
import { AlertasBar } from "@/components/alertas";
import { AvisosBar, AvisosBarSkeleton } from "@/components/avisos-bar";
import { BottomNavStatic } from "@/components/bottom-nav";
import { SideNavStatic } from "@/components/side-nav";
import { TempoReal } from "@/components/tempo-real";
import { BottomNavWithBadges, EspacoTopoMobile, FabPedidoWithSpaces, SideNavWithSpaces } from "@/components/side-nav-server";
import { HideOnHome } from "@/components/hide-on-home";

// < 1024px: menu inferior; ≥ 1024px: barra lateral fixa, barra superior com busca e conteúdo até 1168px
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh lg:pl-[272px]">
      <TempoReal />
      <Suspense fallback={<SideNavStatic />}>
        <SideNavWithSpaces />
      </Suspense>
      <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col md:max-w-none">
        <Suspense fallback={<div className="h-14 lg:hidden" />}>
          <EspacoTopoMobile />
        </Suspense>
        <Suspense>
          <AlertasBar />
        </Suspense>
        <Suspense fallback={<AvisosBarSkeleton />}>
          <HideOnHome keepDesktop>
            <AvisosBar />
          </HideOnHome>
        </Suspense>
        {/* espaço para o menu inferior e o botão + Pedido */}
        <div className="mx-auto w-full flex-1 pb-44 lg:max-w-[1168px] lg:px-4 lg:pb-12 lg:pt-3">{children}</div>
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
