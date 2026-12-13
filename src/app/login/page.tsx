import { Suspense } from "react";
import { LogoMark } from "@/components/logo";
import { LoginForm } from "./login-form";

type SP = Promise<Record<string, string | string[] | undefined>>;

export default function LoginPage({ searchParams }: { searchParams: SP }) {
  return (
    <main className="flex min-h-dvh w-full items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm glass p-6 sm:p-8">
        <h1 className="flex items-center gap-3 text-3xl font-bold tracking-tight">
          <LogoMark size={44} />
          FORJA
        </h1>
        <p className="mb-8 mt-1 text-sm text-stone-400">Painel da máquina de conteúdo.</p>
        <Suspense>
          <LoginError searchParams={searchParams} />
        </Suspense>
        <LoginForm />
      </div>
    </main>
  );
}

async function LoginError({ searchParams }: { searchParams: SP }) {
  const { erro } = await searchParams;
  if (!erro) return null;
  const text = erro === "acesso" ? "Este e-mail não tem acesso à FORJA." : "O link expirou ou já foi usado. Peça outro.";
  return <p className="mb-4 rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-200">{text}</p>;
}
