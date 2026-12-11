import * as cheerio from "cheerio";
import { normalizeText, cinemaCity } from "./filters";
import { cineverseRequest, newSession, CineverseAccessError, type HttpSession } from "./http";
import type { AudioLanguage, Cinema, Dimension, Film, SessionDate, Showtime, SeatMap, SeatRow, Seat, TicketPrice, TicketPreference, SeatIssue } from "./types";

interface CinemasResponse {
  SponsorName: string;
  Cinemas: Array<{
    Id: string;
    Title: string;
    Slug: string;
    Address: string;
    City: string;
    SiteGroupName?: string;
    SiteGroup?: string | {Name?:string;Title?:string};
    CinemaBranchNo: string;
    VistaCinemaId: string;
    Latitude: string;
    Longitude: string;
    Technologies: Array<{ Name: string }> | string[];
  }>;
}

export async function fetchCinemas(
  session: HttpSession = newSession(),
  filmIds: string[] = [],
): Promise<Cinema[]> {
  const res = await cineverseRequest(session, "/Cinema/GetCinemaListsByFilter", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Requested-With": "XMLHttpRequest",
    },
    body: JSON.stringify({ Latitude: "", Longitude: "", ScheduledFilmIds: filmIds }),
  });
  if (res.status !== 200) {
    throw new Error(`cinemas failed: HTTP ${res.status}`);
  }
  const data = JSON.parse(res.body) as CinemasResponse;
  return data.Cinemas.map((c) => ({
    id: c.Id,
    title: c.Title,
    slug: c.Slug,
    address: c.Address,
    city: cinemaCity(c.City,c.Address,c.Title,c.SiteGroupName ?? (typeof c.SiteGroup==="string"?c.SiteGroup:c.SiteGroup?.Name??c.SiteGroup?.Title)),
    cinemaBranchNo: c.CinemaBranchNo,
    vistaCinemaId: c.VistaCinemaId,
    latitude: c.Latitude,
    longitude: c.Longitude,
    technologies: Array.isArray(c.Technologies)
      ? c.Technologies.map((t) => (typeof t === "string" ? t : t.Name))
      : [],
  }));
}

export async function fetchFilms(
  cinemaId: string | null,
  session: HttpSession = newSession(),
): Promise<Film[]> {
  const body = new URLSearchParams();
  if (cinemaId) body.append("CinemaIds[]", cinemaId);
  const res = await cineverseRequest(session, "/Film/GetAllowedSalesFilmsByFilterView", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
      "X-Requested-With": "XMLHttpRequest",
    },
    body,
  });
  if (res.status !== 200) {
    throw new Error(`films failed: HTTP ${res.status}`);
  }
  return parseFilms(res.body);
}

export function parseFilms(html:string):Film[] {
  const $ = cheerio.load(html);
  const films = new Map<string, Film>();
  $('[id^="film-"], .movie-item-card[data-id]').each((_, el) => {
    const $el = $(el);
    const id = ($el.attr("data-id") || $el.attr("id")?.replace(/^film-/, "") || "").trim();
    if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id) && !$el.is('[id^="film-"]')) return;
    if (!id) return;
    const title = $el.find(".ticket-flow-card-movie-title, .movie-title, h2, h3, h4").first().text().trim()
      || $el.attr("data-film-name")
      || $el.find("[data-film-name]").attr("data-film-name")
      || slugToTitle($el.attr("data-slug") ?? "")
      || "";
    const posterUrl = extractPoster($el, $);
    const detailPath = filmDetailPath($el.attr("data-slug")) ?? $el.find("a[href]").toArray().map(a=>filmDetailPath($(a).attr("href"))).find(Boolean) ?? filmSlugPath($el.attr("data-slug"));
    const previous = films.get(id);
    if (previous) {
      if (!previous.posterUrl && posterUrl) previous.posterUrl = posterUrl;
      if (!previous.detailPath && detailPath) previous.detailPath = detailPath;
      if (!previous.title && title) previous.title = title;
      if (!previous.releaseDate) previous.releaseDate = $el.find(".vision-date").first().text().trim();
      if (!previous.formats.length) previous.formats = ($el.attr("data-movie-format") ?? "").split(",").map(f=>f.trim()).filter(Boolean);
      return;
    }
    films.set(id, {
      posterUrl,
      detailPath,
      id,
      title,
      presale: ($el.attr("data-presales") ?? "").toLowerCase() === "true",
      releaseDate: $el.find(".vision-date").first().text().trim(),
      formats: ($el.attr("data-movie-format") ?? "").split(",").map((f) => f.trim()).filter(Boolean),
    });
  });
  return [...films.values()];
}

export function extractPoster(el: ReturnType<cheerio.CheerioAPI>, $: cheerio.CheerioAPI):string|undefined {
  const candidates:Array<{value:string,explicit:boolean}>=[];
  const add=(value:string|undefined,explicit=false)=>{if(value)candidates.push({value,explicit});};
  const collect=(node:ReturnType<cheerio.CheerioAPI>)=>{
    const cls=node.attr("class")??"";
    const semantic=/poster|afis|afiş|movie[-_ ]?(?:img|image)/i.test(cls);
    for(const key of ["data-poster","data-poster-url","data-poster-image","data-poster-path","data-image","data-image-url","data-img","data-img-src"])add(node.attr(key),key.includes("poster")||semantic);
    for(const key of ["data-src","data-lazy-src","data-original","src","data-background-image","data-bg","data-background","data-lazy","data-original-src"])add(node.attr(key),semantic);
    for(const key of ["srcset","data-srcset"]) {
      for(const item of (node.attr(key)??"").split(","))add(item.trim().split(/\s+/)[0],semantic);
    }
    for(const m of (node.attr("style")??"").matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/gi))add(m[1],semantic);
  };
  collect(el);
  el.find("*").each((_,node)=>collect($(node)));
  for(const {value,explicit} of candidates){
    try{
      const u=new URL(value.replace(/^url\(\s*["']?|["']?\s*\)$/g,""),"https://www.paribucineverse.com");
      if(u.protocol!=="https:"||!/(?:^|\.)(?:marsgate\.tr|paribucineverse\.com)$/i.test(u.hostname))continue;
      if(/placeholder|no[-_]?image|default[-_]?poster|\/assets\/.*(?:icon|logo)/i.test(u.pathname))continue;
      if(/\/(?:poster|posters|afis|afiş)\//i.test(decodeURIComponent(u.pathname))||(explicit&&/\.(?:jpe?g|png|webp|avif)(?:$)/i.test(u.pathname)))return u.href;
    }catch{}
  }
  return undefined;
}

export function filmDetailPath(raw?:string):string|undefined {
  if(!raw)return undefined;
  try{
    const url=new URL(raw,"https://www.paribucineverse.com");
    if(url.origin!=="https://www.paribucineverse.com"||!(/^\/filmler\/[a-z0-9]+(?:-[a-z0-9]+)*\/?$/i.test(url.pathname)||/^\/(?:[a-z0-9-]+\/)?[a-z0-9-]+-filmi(?:-izle)?\/?$/i.test(url.pathname)))return undefined;
    return url.pathname;
  }catch{return undefined;}
}

export function filmSlugPath(raw?:string):string|undefined {
  const slug=(raw??"").replace(/^\/+|\/+$/g,"");
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(slug)?filmDetailPath("/filmler/"+slug):undefined;
}

function slugToTitle(slug: string): string {
  return slug.replace(/^\//, "").split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

export async function fetchSessionDates(
  filmId: string,
  cinemaId: string,
  session: HttpSession = newSession(),
): Promise<SessionDate[]> {
  const body = new URLSearchParams();
  body.append("ScheduledFilmIds[]", filmId);
  body.append("CinemaIds[]", cinemaId);
  const res = await cineverseRequest(session, "/Film/GetFilmSessionDatesView", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
      "X-Requested-With": "XMLHttpRequest",
    },
    body,
  });
  if (res.status !== 200) {
    throw new Error(`session-dates failed: HTTP ${res.status}`);
  }
  const $ = cheerio.load(res.body);
  const dates: SessionDate[] = [];
  $(".calendar-card").each((_, el) => {
    const $el = $(el);
    const date = $el.attr("data-current-firstdate") ?? "";
    const dayName = $el.find(".meeting-datepicker-datename").text().trim();
    const monthLongName = $el.attr("data-month-long-name") ?? "";
    if (date) dates.push({ date, dayName, monthLongName });
  });
  return dates;
}

export async function fetchShowtimes(
  filmId: string,
  cinemaId: string,
  date: string,
  session: HttpSession = newSession(),
): Promise<Showtime[]> {
  const body = new URLSearchParams();
  body.append("FilmIds[]", filmId);
  body.append("CinemaIds[]", cinemaId);
  body.append("Dates[]", date);
  const res = await cineverseRequest(session, "/Film/GetFilmSessionsView", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
      "X-Requested-With": "XMLHttpRequest",
    },
    body,
  });
  if (res.status !== 200) {
    throw new Error(`sessions failed: HTTP ${res.status}`);
  }
  const $ = cheerio.load(res.body);
  const showtimes: Showtime[] = [];
  $(".ticket-flow-card-movie-item").each((_, cardEl) => {
    const $card = $(cardEl);
    const cardTechnologies = $card.attr("data-technologies") ?? $card.find("[data-technologies]").filter((_, el) => $(el).closest(".ticket-flow-movie-datetime").length === 0).first().attr("data-technologies");
    // Card headers look like "3D - ALTY :", "2D - DUB :", "2D :" or (special halls) "ALTY :".
    const formatLabel = $card.find(".ticket-flow-movie-subtitle").first().text()
      .replace(/\s+/g, " ").replace(/\s*:\s*$/, "").trim();
    const dimension: Dimension | null = /\b3D\b/i.test(formatLabel) ? "3D" : /\b2D\b/i.test(formatLabel) ? "2D" : null;
    const language: AudioLanguage | null = /ALTY/i.test(formatLabel) ? "altyazili" : /DUB/i.test(formatLabel) ? "dublaj" : null;
    $card.find(".ticket-flow-movie-datetime").each((_, el) => {
      const $el = $(el);
      const showtimeKey = $el.attr("id")?.replace("showtime-", "") ?? "";
      const href = $el.attr("data-href") ?? "";
      const match = href.match(/~code~([^~]+)~session~(\d+)/);
      if (!match) return;
      const cinemaCode = match[1] ?? "";
      const sessionId = match[2] ?? "";
      const time = $el.text().trim();
      const hallTech = $el.attr("data-technologies") ?? $el.find("[data-technologies]").first().attr("data-technologies") ?? cardTechnologies ?? undefined;
      const dateStr = showtimeKey.slice(0, 8);
      showtimes.push({
        sessionId,
        cinemaCode,
        time,
        timeStr: time,
        dateStr,
        showtimeKey,
        available: ($el.attr("data-session-available") ?? "").toLowerCase() === "true",
        warning: $el.attr("data-warning") ?? "",
        hallTech,
        formatLabel,
        dimension,
        language,
        bookingHref: href,
      });
    });
  });
  return showtimes;
}

export class SeatQueryError extends Error {
  constructor(public readonly kind: SeatIssue["kind"], message: string) {
    super(message);
    this.name = "SeatQueryError";
  }
}

/**
 * Fetch seat map for a session. Needs:
 *  1. GET ticket step page → parse userSessionId + antiforgery token + cheapest TicketTypeCode
 *  2. POST AddTicketWithConcession with the requested ticket quantity
 *  3. POST BookingSeat → HTML seat table
 */
export async function fetchSeatMap(
  cinemaCode: string,
  sessionId: string,
  session: HttpSession = newSession(),
  partySize = 1,
  preference: TicketPreference = "any",
): Promise<SeatMap> {
  const ticketPath = `/biletleme/~step~ticket~code~${cinemaCode}~session~${sessionId}`;
  const page = await cineverseRequest(session, ticketPath, { method: "GET" });
  if (page.status !== 200) {
    throw new Error(`ticket step failed: HTTP ${page.status}`);
  }
  const $page = cheerio.load(page.body);
  if ($page(".ticket-flow-2-option-card").length === 0) {
    throw new Error("sitede bu seans için bilet satışı açık değil");
  }
  const bookingButton = $page("[data-usersessionid][data-cinemaid][data-sessionid]").first();
  const userSessionId = bookingButton.attr("data-usersessionid") ?? $page("[data-usersessionid]").first().attr("data-usersessionid")
    ?? extractAttrByRegex(page.body, "data-usersessionid");
  const antiforgery = $page('input[name="__RequestVerificationToken"]').first().attr("value")
    ?? extractAttrByRegex(
      page.body,
      'name="__RequestVerificationToken" type="hidden" value',
      /value="([^"]+)"/,
    );
  if (!userSessionId) throw new Error("userSessionId not found in ticket step HTML");
  const actualCinemaId = bookingButton.attr("data-cinemaid") || cinemaCode;
  const actualSessionId = bookingButton.attr("data-sessionid") || sessionId;
  const sameId = (a:string,b:string) => a === b || (/^\d+$/.test(a) && /^\d+$/.test(b) && a.replace(/^0+(?=\d)/, "") === b.replace(/^0+(?=\d)/, ""));
  if (!sameId(actualCinemaId,cinemaCode) || !sameId(actualSessionId,sessionId)) throw new SeatQueryError("unknown", "Bilet sayfasındaki sinema veya seans kimliği eşleşmiyor.");
  if (!antiforgery) throw new Error("antiforgery token not found");
  session.userSessionId = userSessionId;
  session.antiforgery = antiforgery;

  const tickets: Array<TicketPrice & { code: string; max: number | null; packageQuantity: number }> = [];
  $page(".ticket-flow-2-option-card[data-tc]").each((_, el) => {
    const card = $page(el);
    if (card.attr("data-isconcessionitem") === "true") return;
    const input = card.find("input[data-price]").first();
    const raw = input.attr("data-price");
    const unit = card.attr("data-unit-price");
    const rawPrice = raw ? Number(raw.replace(",", ".")) : NaN;
    const price = Number.isFinite(rawPrice) ? rawPrice : unit ? Number(unit) / 100 : NaN;
    const name = card.find(".ticket-flow-2-option-title").first().text().trim() || input.attr("name") || "";
    const code = card.attr("data-tc") ?? "";
    const restricted = ["data-isavailableforloyaltymembersonly","data-isredemptionticket","data-isthirdpartymemberticket"].some(a => card.attr(a) === "true");
    const rawMax = card.find("input[data-max]").first().attr("data-max");
    const max = rawMax !== undefined && rawMax.trim() !== "" && Number.isFinite(Number(rawMax)) ? Number(rawMax) : null;
    const packageQuantity = Number(card.attr("data-packagequantity") || 1);
    if (code && name && Number.isFinite(price) && price >= 0) tickets.push({ name, price, code, restricted, max, packageQuantity });
  });
  const candidates = tickets.filter(t => {
    if (t.restricted || t.packageQuantity !== 1) return false;
    const name = normalizeText(t.name);
    if (preference === "student") return /ogrenci/.test(name);
    if (preference === "cinema-day") return /sinema gunu/.test(name);
    if (preference === "full") return (/\b(tam|yetiskin|adult|full|standart|standard)\b/.test(name) || /^sky(?:\s+(?:2d|3d))?$/.test(name)) && !/ogrenci|engelli|cocuk|65 yas|sinema gunu/.test(name);
    return !/ogrenci|engelli|cocuk|65 yas/.test(name);
  }).sort((a,b) => a.price-b.price);
  const ticket = candidates.find(t => t.max === null || t.max >= partySize);
  if (!ticket) {
    if (candidates.length) throw new SeatQueryError("insufficient", `Seçilen bilet türünde ${partySize} kişilik bilet adedi sunulmuyor.`);
    const names = [...new Set(tickets.filter(t=>!t.restricted && t.packageQuantity === 1).map(t=>t.name))];
    throw new SeatQueryError("ticket-unavailable", `Seçilen bilet türü sunulmuyor.${names.length ? " Mevcut türler: "+names.join(", ") : ""}`);
  }
  const bestTc = ticket.code;
  try {
    const addRes = await cineverseRequest(session, "/Ticketing/AddTicketWithConcession", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        "X-Requested-With": "XMLHttpRequest",
        "X-TS-AJAX-Request": "true",
      },
      referer: `https://www.paribucineverse.com${ticketPath}`,
      // Match the official site's jQuery form serialization, not JSON.
      body: new URLSearchParams({
        CinemaId: actualCinemaId,
        SessionId: actualSessionId,
        UserSessionId: userSessionId,
        "TicketTypes[0][TicketTypeCode]": bestTc,
        "TicketTypes[0][Qty]": String(partySize),
      }),
    });
    if (addRes.status !== 200) {
      throw new Error(`AddTicket failed: HTTP ${addRes.status}`);
    }
    let addJson: { Result?: number; ErrorDescription?: string } = {};
    try {
      addJson = JSON.parse(addRes.body);
    } catch {
      throw new Error("AddTicket returned non-JSON (likely redirect to login)");
    }
    if (String(addJson.Result) !== "0") {
      if (String(addJson.Result) === "8") throw new SeatQueryError("insufficient", `Site, seçilen türde ${partySize} kişilik bilet veremedi. Bu durum salonun tamamen dolu olduğunu göstermez.`);
      if (["1","-999"].includes(String(addJson.Result))) throw new SeatQueryError("temporary", `${ticket.name} · ${partySize} kişi: ${addJson.ErrorDescription || "Biletleme isteği site tarafından reddedildi."} (Sonuç: ${String(addJson.Result)}) Koltuk durumu doğrulanamadı.`);
      throw new SeatQueryError("unknown", `Biletleme yanıtı (${String(addJson.Result)}): ${addJson.ErrorDescription ?? "Koltuk durumu doğrulanamadı."}`);
    }

    const bookingBody = new URLSearchParams();
    bookingBody.append("CinemaCode", actualCinemaId);
    bookingBody.append("SessionId", actualSessionId);
    bookingBody.append("UserSessionId", userSessionId);
    const seatRes = await cineverseRequest(session, "/Ticketing/BookingSeat", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        "X-Requested-With": "XMLHttpRequest",
        "X-TS-AJAX-Request": "true",
      },
      referer: `https://www.paribucineverse.com/biletleme/~step~seat~code~${actualCinemaId}~session~${actualSessionId}~user~${userSessionId}`,
      body: bookingBody,
    });
    if (seatRes.status !== 200) {
      throw new Error(`BookingSeat failed: HTTP ${seatRes.status}`);
    }
    if (seatRes.body.trim().length < 50) {
      throw new Error("BookingSeat returned empty body");
    }
    const map = parseSeatMap(seatRes.body);
    map.ticketPrices = tickets.map(({name,price,restricted}) => ({name,price,restricted}));
    map.ticketName = ticket.name;
    map.capturedAt = new Date().toISOString();
    return map;
  } finally {
    // Follow the site's ordinary exit link once; do not re-open BookingSeat
    // as a speculative cancellation check. No seat is selected or purchased.
    // A homepage response alone does not establish server-side cancellation.
    try {
      await cineverseRequest(session, "/", { method: "GET", referer: `https://www.paribucineverse.com${ticketPath}` });
    } catch (e) {
      // An explicit upstream access/rate limit must stop scanning.
      if (e instanceof CineverseAccessError) throw e;
    }
  }
}

function extractAttrByRegex(body: string, needle: string, pattern?: RegExp): string | undefined {
  if (!body.includes(needle)) return undefined;
  const re = pattern ?? new RegExp(`${escapeRegex(needle)}="([^"]+)"`);
  const m = body.match(re);
  return m?.[1];
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function parseSeatMap(html: string): SeatMap {
  const $ = cheerio.load(html);
  const container = $("#seatContainer").first();
  const allowed = (container.attr("data-allowed-cc") ?? container.attr("data-allowedcc") ?? "").split(/[,;\s]+/).filter(Boolean);
  const rawRows: SeatRow[] = [];
  container.find("tr").each((y, tr) => {
    const row = $(tr);
    const letter = row.find(".seat-letter").first().text().trim() || row.find("th").first().text().trim();
    if (!letter) return;
    const seats: Seat[] = [];
    let x = 0;
    row.children("td").each((_, td) => {
      const cell = $(td);
      const classes = (cell.attr("class") ?? "").split(/\s+/);
      if (cell.hasClass("seat-letter")) return;
      const elements = cell.find(".seat[data-number]");
      const width = Math.max(Number(cell.attr("colspan")) || 1, elements.length);
      const loveseat = classes.includes("loveseat");
      const pairId = loveseat && elements.length > 1 ? `${y}:${x}` : undefined;
      elements.each((i, el) => {
        const seat = $(el);
        const number = Number(seat.attr("data-number"));
        const areaCategoryCode = seat.attr("data-cc") ?? "";
        const occupied = classes.includes("occupied");
        const handicapped = classes.includes("handicapped");
        const free = !occupied && !handicapped && !classes.includes("selected") && !seat.hasClass("selected") && classes.some(c => c.startsWith("cc-")) && (!loveseat || !!pairId);
        const state = occupied ? "occupied" : !free ? "unknown" : allowed.length && !allowed.includes(areaCategoryCode) ? "other" : "free";
        if (Number.isFinite(number)) seats.push({ row: letter, rowIndex: y, col: x+i, number, areaCategoryCode, area: Number(seat.attr("data-a") ?? 0), occupied, handicapped, loveseat, pairId, state });
      });
      x += width;
    });
    if (seats.length) rawRows.push({ letter, rowIndex: y, seats });
  });
  const rows = rawRows.reverse().map((r,i) => ({...r,rowIndex:i,seats:r.seats.map(s => ({...s,rowIndex:i}))}));
  const totalSeats = rows.reduce((n,r) => n+r.seats.length,0);
  if (!totalSeats) throw new Error("Koltuk haritası boş veya tanınmıyor.");
  const occupiedSeats = rows.reduce((n,r) => n+r.seats.filter(s => s.state === "occupied").length,0);
  const availableSeats = rows.reduce((n,r) => n+r.seats.filter(s => s.state === "free").length,0);
  return {rows,totalRows:rows.length,totalSeats,occupiedSeats,availableSeats};
}
