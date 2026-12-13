import { Suspense } from "react";
import { RequestForm } from "@/components/request-form";
import { Empty, ListSkeleton, PageHeader } from "@/components/ui";
import { getSpaces } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

export default function NovoPedidoPage() {
  return (
    <main>
      <PageHeader title="Novo pedido" />
      <Suspense fallback={<ListSkeleton rows={6} />}>
        <Novo />
      </Suspense>
    </main>
  );
}

async function Novo() {
  const spaces = await getSpaces(await createClient());
  if (!spaces.length) return <Empty>Crie um espaço primeiro.</Empty>;
  return (
    <div className="max-w-3xl px-4 py-4">
      <RequestForm spaces={spaces.map(({ id, name, slug, timezone }) => ({ id, name, slug, timezone }))} />
    </div>
  );
}
