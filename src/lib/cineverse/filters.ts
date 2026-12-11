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

const provinces = "Adana|Adıyaman|Afyonkarahisar|Ağrı|Aksaray|Amasya|Ankara|Antalya|Ardahan|Artvin|Aydın|Balıkesir|Bartın|Batman|Bayburt|Bilecik|Bingöl|Bitlis|Bolu|Burdur|Bursa|Çanakkale|Çankırı|Çorum|Denizli|Diyarbakır|Düzce|Edirne|Elazığ|Erzincan|Erzurum|Eskişehir|Gaziantep|Giresun|Gümüşhane|Hakkâri|Hatay|Iğdır|Isparta|İstanbul|İzmir|Kahramanmaraş|Karabük|Karaman|Kars|Kastamonu|Kayseri|Kırıkkale|Kırklareli|Kırşehir|Kilis|Kocaeli|Konya|Kütahya|Malatya|Manisa|Mardin|Mersin|Muğla|Muş|Nevşehir|Niğde|Ordu|Osmaniye|Rize|Sakarya|Samsun|Siirt|Sinop|Sivas|Şanlıurfa|Şırnak|Tekirdağ|Tokat|Trabzon|Tunceli|Uşak|Van|Yalova|Yozgat|Zonguldak".split("|");
const provinceNames = new Map(provinces.map(p=>[normalizeText(p),p]));
const cityAliases: Record<string,string> = {"afyon":"Afyonkarahisar","maras":"Kahramanmaraş","urfa":"Şanlıurfa","icel":"Mersin","izmit":"Kocaeli","adapazari":"Sakarya","istanbul avrupa":"İstanbul","istanbul anadolu":"İstanbul","istanbul asya":"İstanbul","istanbul avrupa yakasi":"İstanbul","istanbul anadolu yakasi":"İstanbul","istanbul asya yakasi":"İstanbul","avrupa yakasi istanbul":"İstanbul","anadolu yakasi istanbul":"İstanbul"};

export function canonicalCity(value:unknown):string {
  if(typeof value!=="string")return "";
  const cleaned=value.normalize("NFC").replace(/\s+/g," ").trim();
  const key=normalizeText(cleaned).replace(/[()\-_/]+/g," ").replace(/\s+/g," ").trim();
  if(!key||/^(null|undefined|tum sehirler|tumu|sehir sec|diger)$/.test(key))return "";
  return provinceNames.get(key) ?? cityAliases[key] ?? cleaned;
}
export function cityKey(value:unknown):string { return normalizeText(canonicalCity(value)); }
export function listCities(cinemas:ReadonlyArray<{city:string}>):string[] {
  const unique=new Map<string,string>();
  for(const c of cinemas){const name=canonicalCity(c.city);if(name&&!unique.has(cityKey(name)))unique.set(cityKey(name),name);}
  return [...unique.values()].sort(trSort);
}
