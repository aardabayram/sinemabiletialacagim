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
const cityAliases = new Map(Object.entries({
  afyon:"Afyon",maras:"Kahramanmaraş",urfa:"Şanlıurfa",icel:"Mersin",izmit:"Kocaeli",adapazari:"Sakarya"
}));
const ISTANBUL_EUROPE = "İstanbul Avrupa";
const ISTANBUL_ASIA = "İstanbul Anadolu";
export function canonicalCity(value:unknown):string {
  if(typeof value!=="string")return "";
  const cleaned=value.normalize("NFC").replace(/\s+/g," ").trim();
  const key=normalizeText(cleaned).replace(/[^a-z0-9]+/g," ").trim();
  if(!key||/^(null|undefined|tum sehirler|tumu|sehir sec|diger)$/.test(key))return "";
  const words=key.split(" ");
  if(words.includes("istanbul")){
    if(words.includes("avrupa")||words.includes("europe"))return ISTANBUL_EUROPE;
    if(words.includes("anadolu")||words.includes("asya")||words.includes("asia"))return ISTANBUL_ASIA;
    return "İstanbul";
  }
  const direct=provinceNames.get(key) ?? cityAliases.get(key);
  if(direct)return direct==="Afyonkarahisar"?"Afyon":direct;
  // Province names may come before or after the district in the raw API.
  const matches=[...new Set(words.map(word=>provinceNames.get(word) ?? cityAliases.get(word)).filter((name):name is string=>!!name))];
  if(matches.length===1)return matches[0]==="Afyonkarahisar"?"Afyon":matches[0]!;
  return cleaned;
}
export function cityKey(value:unknown):string { return normalizeText(canonicalCity(value)); }
export function isKnownCity(value:unknown):boolean {
  const key=cityKey(value);
  return provinceNames.has(key)||key==="afyon"||key===cityKey(ISTANBUL_EUROPE)||key===cityKey(ISTANBUL_ASIA);
}
const europeanDistricts = "arnavutkoy avcilar bagcilar bahcelievler bakirkoy basaksehir bayrampasa besiktas beylikduzu beyoglu buyukcekmece catalca esenler esenyurt eyupsultan eyup fatih gaziosmanpasa gungoren kagithane kucukcekmece sariyer silivri sultangazi sisli zeytinburnu".split(" ");
const asianDistricts = "adalar atasehir beykoz cekmekoy kadikoy kartal maltepe pendik sancaktepe sultanbeyli sile tuzla umraniye uskudar".split(" ");
export function cinemaCity(raw:unknown,address?:string,title?:string,siteGroup?:unknown):string {
  const base=canonicalCity(raw);
  const group=canonicalCity(siteGroup);
  if((!base||base==="İstanbul")&&(group===ISTANBUL_EUROPE||group===ISTANBUL_ASIA))return group;
  if(base!=="İstanbul")return base;
  const classify=(value:string)=>{
    const words=normalizeText(value).split(/[^a-z0-9]+/);
    const europe=europeanDistricts.some(d=>words.includes(d));
    const asia=asianDistricts.some(d=>words.includes(d));
    return europe===asia?"":europe?ISTANBUL_EUROPE:ISTANBUL_ASIA;
  };
  const fromAddress=classify(address??"");
  const fromTitle=classify(title??"");
  if(fromAddress&&fromTitle&&fromAddress!==fromTitle)return base;
  return fromAddress||fromTitle||base;
}
export function listCities(cinemas:ReadonlyArray<{city:string}>):string[] {
  const unique=new Map<string,string>();
  for(const c of cinemas){
    const name=canonicalCity(c.city);
    // No extra generic Istanbul selector; do not invent a side for unresolved records.
    if(name&&name!=="İstanbul"&&isKnownCity(name)&&!unique.has(cityKey(name)))unique.set(cityKey(name),name);
  }
  return [...unique.values()].sort(trSort);
}
