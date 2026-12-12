import { Suspense } from "react";
import { BottomNav, BottomNavStatic } from "@/components/bottom-nav";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col">
      <div className="flex-1 pb-24">{children}</div>
      <Suspense fallback={<BottomNavStatic />}>
        <BottomNav />
      </Suspense>
    </div>
  );
}
