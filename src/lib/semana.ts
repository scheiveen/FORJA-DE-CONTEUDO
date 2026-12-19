// Tela Semana: 7 dias a partir de um dia, linhas por hora e alerta de posts colados no mesmo Instagram.

import { addDays, localNaiveToUtc, toLocalNaive } from "./time";

export type WeekPiece = {
  id: string;
  title: string;
  codigo: string;
  stage: string;
  format: string;
  mode: string;
  platforms: string[];
  scheduled_at: string;
  spaceName: string;
  igAccount: string | null; // conta Zernio de Instagram do espaço
  adjustment: boolean;
  urgent: string | null; // selo: não aprovada e sai em menos de 2h
};

/** "YYYY-MM-DD" válido ou hoje no fuso. */
export function weekStart(param: unknown, tz: string, now: Date) {
  return typeof param === "string" && /^\d{4}-\d{2}-\d{2}$/.test(param) && !Number.isNaN(Date.parse(param)) ? param : toLocalNaive(now, tz).slice(0, 10);
}

/** 7 dias a partir de `start` e o intervalo [from, to) em UTC. */
export function weekRange(start: string, tz: string) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  return { days, from: localNaiveToUtc(`${start}T00:00:00`, tz), to: localNaiveToUtc(`${addDays(start, 7)}T00:00:00`, tz) };
}

/** Distribui as peças em dia × hora (no fuso), só com as horas que têm peça. */
export function weekGrid(pieces: WeekPiece[], days: string[], tz: string) {
  const cells = new Map<string, WeekPiece[]>(); // "YYYY-MM-DD|HH"
  const hours = new Set<string>();
  const byDay = new Map<string, WeekPiece[]>(days.map((d) => [d, []]));
  for (const p of [...pieces].sort((a, b) => Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at))) {
    const local = toLocalNaive(new Date(p.scheduled_at), tz);
    const day = local.slice(0, 10);
    if (!byDay.has(day)) continue;
    const hour = local.slice(11, 13);
    hours.add(hour);
    byDay.get(day)!.push(p);
    const key = `${day}|${hour}`;
    cells.set(key, [...(cells.get(key) ?? []), p]);
  }
  return { hours: [...hours].sort(), cells, byDay };
}

export const CONFLICT_MS = 60 * 60 * 1000;

/** Pares de posts no mesmo Instagram a menos de 1h. Devolve os ids envolvidos e os pares. */
export function igConflicts(pieces: WeekPiece[]) {
  const ig = pieces.filter((p) => p.platforms.includes("instagram")).sort((a, b) => Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at));
  const pairs: [WeekPiece, WeekPiece][] = [];
  for (let i = 0; i < ig.length; i++)
    for (let j = i + 1; j < ig.length && Date.parse(ig[j].scheduled_at) - Date.parse(ig[i].scheduled_at) < CONFLICT_MS; j++) {
      const acc = (p: WeekPiece) => p.igAccount ?? `espaco:${p.spaceName}`;
      if (acc(ig[i]) === acc(ig[j])) pairs.push([ig[i], ig[j]]);
    }
  return { ids: new Set(pairs.flat().map((p) => p.id)), pairs };
}

/** Cor por etapa (etapas padrão; as personalizadas ficam neutras). */
export function stageTone(stage: string, adjustment: boolean) {
  if (adjustment) return "border-red-500/60 bg-red-500/15 text-red-100";
  return (
    {
      Pauta: "border-stone-600 bg-stone-800 text-stone-200",
      Roteiro: "border-violet-500/50 bg-violet-500/15 text-violet-100",
      "Revisão": "border-amber-500/50 bg-amber-500/15 text-amber-100",
      "Produção": "border-sky-500/50 bg-sky-500/15 text-sky-100",
      "Aguardando aprovação": "border-accent-500/60 bg-accent-500/20 text-accent-100",
      Aprovado: "border-teal-500/50 bg-teal-500/15 text-teal-100",
      Agendado: "border-emerald-500/50 bg-emerald-500/15 text-emerald-100",
      Publicado: "border-teal-400/40 bg-teal-400/10 text-teal-100",
    }[stage] ?? "border-stone-600 bg-stone-800 text-stone-200"
  );
}

export const FORMAT_ICON: Record<string, string> = { reel: "▶", carrossel: "▦", post: "▣", short: "▮", story: "◔" };
export const MODE_ICON: Record<string, string> = { feed: "●", trial: "◐" };
