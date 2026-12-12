// Datas no fuso do espaço, sem dependências: o banco guarda timestamptz (UTC) e o Zernio
// recebe "hora local sem fuso" + timezone.

const pad = (n: number) => String(n).padStart(2, "0");

function partsIn(date: Date, tz: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return { y: get("year"), m: get("month"), d: get("day"), h: get("hour"), mi: get("minute"), s: get("second") };
}

/** Diferença (ms) entre a hora local do fuso e UTC naquele instante. */
function offsetMs(date: Date, tz: string) {
  const p = partsIn(date, tz);
  const asUtc = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** Instante → "YYYY-MM-DDTHH:mm:ss" no fuso (o formato que o Zernio espera em scheduledFor). */
export function toLocalNaive(date: Date, tz: string): string {
  const p = partsIn(date, tz);
  return `${p.y}-${pad(p.m)}-${pad(p.d)}T${pad(p.h)}:${pad(p.mi)}:${pad(p.s)}`;
}

/** "YYYY-MM-DDTHH:mm[:ss]" no fuso → instante UTC. */
export function localNaiveToUtc(naive: string, tz: string): Date {
  const m = naive.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/);
  if (!m) throw new Error(`Data inválida: ${naive}`);
  const [, y, mo, d, h = "0", mi = "0", s = "0"] = m;
  const guess = Date.UTC(+y, +mo - 1, +d, +h, +mi, +s);
  const first = guess - offsetMs(new Date(guess), tz);
  const second = offsetMs(new Date(first), tz);
  return new Date(guess - second);
}

/** Soma dias a uma data "YYYY-MM-DD". */
export function addDays(ymd: string, days: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

export type DayFilter = "hoje" | "amanha" | "semana";
export const DAY_FILTERS: { value: DayFilter; label: string }[] = [
  { value: "hoje", label: "Hoje" },
  { value: "amanha", label: "Amanhã" },
  { value: "semana", label: "Semana" },
];

export function parseDayFilter(v: unknown): DayFilter {
  return v === "amanha" || v === "semana" ? v : "hoje";
}

/** Intervalo [from, to) do filtro, em UTC, contado no fuso informado. */
export function dayRange(filter: DayFilter, tz: string, now: Date = new Date()) {
  const today = toLocalNaive(now, tz).slice(0, 10);
  const startDay = filter === "amanha" ? addDays(today, 1) : today;
  const endDay = addDays(startDay, filter === "semana" ? 7 : 1);
  return { from: localNaiveToUtc(`${startDay}T00:00:00`, tz), to: localNaiveToUtc(`${endDay}T00:00:00`, tz) };
}

/** "18:30" no fuso. */
export function hourLabel(iso: string, tz: string) {
  return toLocalNaive(new Date(iso), tz).slice(11, 16);
}

/** "sáb., 12/12" no fuso. */
export function dayLabel(iso: string, tz: string) {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: tz, weekday: "short", day: "2-digit", month: "2-digit" }).format(new Date(iso));
}
