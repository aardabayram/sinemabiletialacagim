import { timeMatches, trSort } from "./filters";
import { HALL_OPTIONS, hallTypes, type HallType } from "./hallTypes";
import type { FormatCombo, SearchResult, SearchResultSession, SessionMatch, Showtime } from "./types";

// Sonuç ekranındaki istemci tarafı filtreler. Yalnızca zaten gelmiş sonuç
// üzerinde çalışır; Cineverse'e yeni istek göndermez.

export type TimeBand = "all" | "day" | "evening" | "night";
export type FormatKey = FormatCombo | "unknown";

export interface ResultFilters {
  cinemaIds: string[]; // boş = hepsi
  days: string[]; // YYYYMMDD, boş = hepsi
  timeBand: TimeBand;
  formats: FormatKey[]; // boş = hepsi
  hallTypes: HallType[]; // boş = hepsi
  maxPrice: number | null; // kişi başı TL, null = sınırsız
  includeUnknownPrice: boolean;
  minScore: number | null; // 0–100, null = sınırsız
}

export interface FilterOptions {
  total: number;
  cinemas: Array<{ id: string; title: string; count: number }>;
  days: Array<{ value: string; count: number }>;
  timeBands: Array<{ value: Exclude<TimeBand, "all">; count: number }>;
  formats: Array<{ value: FormatKey; count: number }>;
  hallTypes: Array<{ value: HallType; count: number }>;
  priceRange: { min: number; max: number } | null;
  hasUnknownPrice: boolean;
  hasScores: boolean;
}

export const EMPTY_FILTERS: ResultFilters = {
  cinemaIds: [],
  days: [],
  timeBand: "all",
  formats: [],
  hallTypes: [],
  maxPrice: null,
  includeUnknownPrice: true,
  minScore: null,
};

// Sihirbazdaki hazır saat aralıklarıyla aynı (dakika cinsinden).
export const TIME_BANDS: Record<Exclude<TimeBand, "all">, readonly [number, number]> = {
  day: [10 * 60, 17 * 60],
  evening: [17 * 60, 23 * 60 + 59],
  night: [21 * 60, 2 * 60],
};
const BAND_ORDER = ["day", "evening", "night"] as const;
const FORMAT_ORDER: FormatKey[] = ["2D-altyazili", "2D-dublaj", "3D-altyazili", "3D-dublaj", "unknown"];

export const sessionKey = (s: { showtime: Showtime }) => s.showtime.cinemaCode + ":" + s.showtime.sessionId;

export function sessionPrice(s: SearchResultSession): number | null {
  return s.seatMap.ticketPrices?.find(t => t.name === s.seatMap.ticketName)?.price ?? null;
}

export function formatKey(st: Showtime): FormatKey {
  return st.dimension && st.language ? `${st.dimension}-${st.language}` : "unknown";
}

function minutesOf(time: string): number {
  const match = /^(\d{1,2}):(\d{2})/.exec(time);
  return match ? Number(match[1]) * 60 + Number(match[2]) : NaN;
}

export function inTimeBand(time: string, band: TimeBand): boolean {
  if (band === "all") return true;
  const [start, end] = TIME_BANDS[band];
  return timeMatches(minutesOf(time), start, end);
}

/** Sinema, gün, saat, format ve salon. Fiyat/puan uygulamaz (haritasız seanslarda bu veri yok). */
export function matchesShowtimeFilters(m: SessionMatch, f: ResultFilters): boolean {
  const st = m.showtime;
  return (!f.cinemaIds.length || f.cinemaIds.includes(m.cinema.id))
    && (!f.days.length || f.days.includes(st.dateStr))
    && inTimeBand(st.time, f.timeBand)
    && (!f.formats.length || f.formats.includes(formatKey(st)))
    && (!f.hallTypes.length || hallTypes(st.hallTech, st.formatLabel).some(t => f.hallTypes.includes(t)));
}

export function matchesSessionFilters(s: SearchResultSession, f: ResultFilters): boolean {
  if (!matchesShowtimeFilters(s, f)) return false;
  const price = sessionPrice(s);
  if (price === null ? !f.includeUnknownPrice : f.maxPrice !== null && price > f.maxPrice) return false;
  const score = s.suggestedGroups[0]?.score;
  // Önerisi olmayan seanslar zaten "yan yana yer yok" grubunda; puan filtresi onları etkilemez.
  if (f.minScore !== null && s.suggestedGroups.length > 0 && (score ?? 0) < f.minScore) return false;
  return true;
}

export function filterOptions(result: SearchResult): FilterOptions {
  const unique = new Map<string, SessionMatch>();
  for (const s of [...result.sessions, ...(result.matches ?? [])]) if (!unique.has(sessionKey(s))) unique.set(sessionKey(s), s);
  const all = [...unique.values()];
  const tally = <K,>(keys: (m: SessionMatch) => K[]) => {
    const counts = new Map<K, number>();
    for (const m of all) for (const k of new Set(keys(m))) counts.set(k, (counts.get(k) ?? 0) + 1);
    return counts;
  };
  const cinemaTitles = new Map(all.map(m => [m.cinema.id, m.cinema.title]));
  const cinemaCounts = tally(m => [m.cinema.id]);
  const dayCounts = tally(m => [m.showtime.dateStr]);
  const formatCounts = tally(m => [formatKey(m.showtime)]);
  const hallCounts = tally(m => hallTypes(m.showtime.hallTech, m.showtime.formatLabel));
  const prices = result.sessions.map(sessionPrice);
  const known = prices.filter((p): p is number => p !== null);
  return {
    total: all.length,
    cinemas: [...cinemaCounts].map(([id, count]) => ({ id, title: cinemaTitles.get(id) ?? id, count })).sort((a, b) => trSort(a.title, b.title)),
    days: [...dayCounts].map(([value, count]) => ({ value, count })).sort((a, b) => a.value.localeCompare(b.value)),
    timeBands: BAND_ORDER.map(value => ({ value, count: all.filter(m => inTimeBand(m.showtime.time, value)).length })).filter(b => b.count > 0),
    formats: FORMAT_ORDER.filter(v => formatCounts.has(v)).map(value => ({ value, count: formatCounts.get(value)! })),
    hallTypes: HALL_OPTIONS.filter(o => hallCounts.has(o.value)).map(o => ({ value: o.value, count: hallCounts.get(o.value)! })),
    priceRange: known.length ? { min: Math.min(...known), max: Math.max(...known) } : null,
    hasUnknownPrice: known.length < prices.length,
    hasScores: result.sessions.some(s => s.suggestedGroups[0]?.score !== undefined),
  };
}

/** Sonuç değişince artık var olmayan seçenekleri seçimden ayıklar. */
export function pruneFilters(f: ResultFilters, o: FilterOptions): ResultFilters {
  return {
    cinemaIds: f.cinemaIds.filter(id => o.cinemas.some(c => c.id === id)),
    days: f.days.filter(d => o.days.some(x => x.value === d)),
    timeBand: f.timeBand === "all" || o.timeBands.some(b => b.value === f.timeBand) ? f.timeBand : "all",
    formats: f.formats.filter(v => o.formats.some(x => x.value === v)),
    hallTypes: f.hallTypes.filter(v => o.hallTypes.some(x => x.value === v)),
    maxPrice: o.priceRange ? f.maxPrice : null,
    includeUnknownPrice: f.includeUnknownPrice || !o.hasUnknownPrice,
    minScore: o.hasScores ? f.minScore : null,
  };
}

export function activeFilterCount(f: ResultFilters): number {
  return [
    f.cinemaIds.length > 0,
    f.days.length > 0,
    f.timeBand !== "all",
    f.formats.length > 0,
    f.hallTypes.length > 0,
    f.maxPrice !== null,
    !f.includeUnknownPrice,
    f.minScore !== null,
  ].filter(Boolean).length;
}
