import { Suspense } from "react";
import { PieceForm } from "@/components/piece-form";
import { ListSkeleton, Empty, PageHeader } from "@/components/ui";
import { getSpaces } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

export default function NovaPecaPage() {
  return (
    <main>
      <PageHeader title="Nova peça" />
      <Suspense fallback={<ListSkeleton rows={6} />}>
        <Nova />
      </Suspense>
    </main>
  );
}

async function Nova() {
  const db = await createClient();
  const spaces = await getSpaces(db);
  if (!spaces.length) return <Empty>Crie um espaço primeiro.</Empty>;
  const s = spaces[0];
  return (
    <div className="max-w-3xl px-4 py-4">
      <PieceForm
        spaces={spaces.map(({ id, name, slug, stages, timezone }) => ({ id, name, slug, stages, timezone }))}
        initial={{ space_id: s.id, title: "", format: "reel", platforms: ["instagram"], mode: "feed", scheduled_local: "", caption: "", youtube_title: "", cover_url: "", media: "", stage: s.stages[0] ?? "", notes: "" }}
      />
    </div>
  );
}
