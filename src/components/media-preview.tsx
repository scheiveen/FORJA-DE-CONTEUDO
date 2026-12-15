"use client";

import { useRef, useState } from "react";
import type { ResolvedMedia } from "@/lib/media";

// altura máxima 70vh: limitar a largura (70vh × proporção) mantém 9:16 ou 4:5 sem esticar
const BOX = {
  "9/16": { aspect: "aspect-[9/16]", cap: "max-w-[39.375vh]", full: "max-w-[calc(68dvh*0.5625)]" },
  "4/5": { aspect: "aspect-[4/5]", cap: "max-w-[56vh]", full: "max-w-[calc(68dvh*0.8)]" },
};

/** Preview real: vídeo com player; várias mídias = carrossel com swipe (scroll-snap). */
/** full = tela cheia (visualizador): até 68% da altura, para a legenda aparecer logo abaixo, em vez de 70vh. */
export function MediaPreview({ media, cover, ratio = "4/5", full = false }: { media: ResolvedMedia[]; cover: string | null; ratio?: keyof typeof BOX; full?: boolean }) {
  const { aspect } = BOX[ratio];
  const cap = full ? BOX[ratio].full : BOX[ratio].cap;
  const rowRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);

  if (media.length === 0) {
    return <div className={`${aspect} ${cap} mx-auto flex w-full items-center justify-center rounded-xl bg-stone-800 text-sm text-stone-500`}>Sem mídia</div>;
  }

  const onScroll = () => {
    const el = rowRef.current;
    if (!el) return;
    setIndex(Math.round(el.scrollLeft / el.clientWidth));
  };

  const go = (i: number) => rowRef.current?.scrollTo({ left: i * (rowRef.current?.clientWidth ?? 0), behavior: "smooth" });

  return (
    <div className={`relative mx-auto w-full ${cap} overflow-hidden rounded-xl bg-black`}>
      <div ref={rowRef} onScroll={onScroll} className="snap-row flex w-full overflow-x-auto">
        {media.map((m, i) => (
          <div key={i} className={`${aspect} w-full shrink-0 grow-0 basis-full`}>
            {m.type === "video" ? (
              <video
                src={m.url || undefined}
                poster={i === 0 ? (cover ?? undefined) : undefined}
                controls
                playsInline
                preload="metadata"
                className="h-full w-full bg-black object-contain"
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={m.url} alt={`Mídia ${i + 1}`} loading="lazy" className="h-full w-full object-contain" />
            )}
          </div>
        ))}
      </div>
      {media.length > 1 && (
        <>
          <div className="pointer-events-none absolute right-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-xs text-white">
            {index + 1}/{media.length}
          </div>
          <div className="absolute inset-x-0 bottom-2 flex justify-center gap-1.5">
            {media.map((_, i) => (
              <button
                key={i}
                type="button"
                aria-label={`Ir para mídia ${i + 1}`}
                onClick={() => go(i)}
                className={`h-1.5 rounded-full transition-all ${i === index ? "w-4 bg-white" : "w-1.5 bg-white/50"}`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
