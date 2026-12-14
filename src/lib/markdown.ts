// Markdown mínimo do resumo do Radar: títulos (#, ##, ###), listas (- * 1.), parágrafos e, dentro da linha,
// **negrito**, *itálico*, `código` e [texto](https://…). Vira dados; o componente monta o React (sem HTML cru).
// shortcut: sem tabelas, citações nem listas aninhadas; trocar por uma lib de markdown se o Hermes passar a usar.

export type Inline = { t: "text" | "b" | "i" | "code"; v: string } | { t: "a"; v: string; href: string };
export type Block = { t: "h"; level: 1 | 2 | 3; c: Inline[] } | { t: "p"; c: Inline[] } | { t: "ul" | "ol"; items: Inline[][] };

const INLINE = /\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|\*([^*\s][^*]*?)\*|_([^_\s][^_]*?)_/g;

export function parseInline(s: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const m of s.matchAll(INLINE)) {
    if (m.index > last) out.push({ t: "text", v: s.slice(last, m.index) });
    if (m[1] != null) out.push({ t: "b", v: m[1] });
    else if (m[2] != null) out.push({ t: "code", v: m[2] });
    else if (m[3] != null) out.push({ t: "a", v: m[3], href: m[4] });
    else out.push({ t: "i", v: m[5] ?? m[6] });
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push({ t: "text", v: s.slice(last) });
  return out;
}

export function parseMarkdown(md: string): Block[] {
  const blocks: Block[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) blocks.push({ t: "p", c: parseInline(para.join(" ")) });
    para = [];
  };
  for (const raw of md.split(/\r?\n/)) {
    const line = raw.trim();
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    const li = /^(?:([-*+])|\d+[.)])\s+(.*)$/.exec(line);
    if (!line) flush();
    else if (h) {
      flush();
      blocks.push({ t: "h", level: Math.min(h[1].length, 3) as 1 | 2 | 3, c: parseInline(h[2]) });
    } else if (li) {
      flush();
      const kind = li[1] ? "ul" : "ol";
      const prev = blocks.at(-1);
      if (prev?.t === kind) prev.items.push(parseInline(li[2]));
      else blocks.push({ t: kind, items: [parseInline(li[2])] });
    } else para.push(line);
  }
  flush();
  return blocks;
}
