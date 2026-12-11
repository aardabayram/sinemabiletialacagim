export const trSort = (a: string, b: string) => a.localeCompare(b, "tr", { numeric: true, sensitivity: "base" });
export function normalizeText(value: string) {
  return value.toLocaleLowerCase("tr-TR").normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/ı/g, "i").trim();
}
export function todayInTurkey(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const part = (type: string) => parts.find(p => p.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}
export function shiftDate(day: string, offset: number): string {
  const date = new Date(day + "T00:00:00Z");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0,10) !== day) throw new Error("Geçersiz tarih.");
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0,10);
}
export function dateRange(first: string, last: string): string[] {
  shiftDate(first, 0); shiftDate(last, 0);
  if (last < first || last > shiftDate(first, 6)) throw new Error("İlk ve son gün arasında en fazla 7 takvim günü olabilir.");
  const days: string[] = [];
  for (let d = first; d <= last; d = shiftDate(d, 1)) days.push(d);
  return days;
}
export function timeMatches(time: number, start: number, end: number) {
  return Number.isFinite(time) && (start <= end ? time >= start && time <= end : time >= start || time <= end);
}
