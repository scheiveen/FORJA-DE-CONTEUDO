import { parseMarkdown, type Inline } from "@/lib/markdown";

function Line({ c }: { c: Inline[] }) {
  return c.map((x, i) => {
    if (x.t === "b") return <strong key={i} className="font-semibold text-white">{x.v}</strong>;
    if (x.t === "i") return <em key={i}>{x.v}</em>;
    if (x.t === "code") return <code key={i} className="rounded bg-white/10 px-1 font-mono text-[0.9em]">{x.v}</code>;
    if (x.t === "a")
      return (
        <a key={i} href={x.href} target="_blank" rel="noopener noreferrer" className="break-all text-accent-300 underline">
          {x.v}
        </a>
      );
    return <span key={i}>{x.v}</span>;
  });
}

const H = { 1: "text-lg font-semibold", 2: "text-base font-semibold", 3: "text-sm font-semibold uppercase tracking-wide text-stone-300" };

/** Markdown do Hermes (só o subconjunto de lib/markdown), sem HTML cru. */
export function Markdown({ md }: { md: string }) {
  return (
    <div className="space-y-3 break-words text-[15px] leading-relaxed text-stone-200">
      {parseMarkdown(md).map((b, i) => {
        if (b.t === "h") {
          const Tag = `h${b.level + 1}` as "h2" | "h3" | "h4";
          return (
            <Tag key={i} className={`${H[b.level]} pt-1`}>
              <Line c={b.c} />
            </Tag>
          );
        }
        if (b.t === "p")
          return (
            <p key={i}>
              <Line c={b.c} />
            </p>
          );
        const List = b.t;
        return (
          <List key={i} className={`space-y-1 pl-5 ${b.t === "ul" ? "list-disc" : "list-decimal"}`}>
            {b.items.map((it, j) => (
              <li key={j}>
                <Line c={it} />
              </li>
            ))}
          </List>
        );
      })}
    </div>
  );
}
