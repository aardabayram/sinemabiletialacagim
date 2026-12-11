import * as cheerio from "cheerio";
import { cineverseRequest, newSession, type HttpSession } from "./http";
import type { AudioLanguage, Cinema, Dimension, Film, SessionDate, Showtime, SeatMap, SeatRow, Seat } from "./types";

interface CinemasResponse {
  SponsorName: string;
  Cinemas: Array<{
    Id: string;
    Title: string;
    Slug: string;
    Address: string;
    City: string;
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
    city: c.City,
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
  const $ = cheerio.load(res.body);
  const films = new Map<string, Film>();
  $('[id^="film-"]').each((_, el) => {
    const $el = $(el);
    const id = $el.attr("id")?.replace("film-", "") ?? "";
    if (!id || films.has(id)) return;
    const title = $el.find(".ticket-flow-card-movie-title, .movie-title, h2, h3, h4").first().text().trim()
      || $el.attr("data-film-name")
      || $el.find("[data-film-name]").attr("data-film-name")
      || slugToTitle($el.attr("data-slug") ?? "")
      || "";
    films.set(id, {
      id,
      title,
      presale: ($el.attr("data-presales") ?? "").toLowerCase() === "true",
      releaseDate: $el.find(".vision-date").first().text().trim(),
      formats: ($el.attr("data-movie-format") ?? "").split(",").map((f) => f.trim()).filter(Boolean),
    });
  });
  return [...films.values()];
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
    const hallTech = $card.find("[data-technologies]").first().attr("data-technologies") ?? undefined;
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

/**
 * Fetch seat map for a session. Needs:
 *  1. GET ticket step page → parse userSessionId + antiforgery token + cheapest TicketTypeCode
 *  2. POST AddTicketWithConcession with 1 ticket (JSON) → server registers allocation = 1
 *  3. POST BookingSeat → HTML seat table
 */
export async function fetchSeatMap(
  cinemaCode: string,
  sessionId: string,
  session: HttpSession = newSession(),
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
  const userSessionId = $page("[data-usersessionid]").first().attr("data-usersessionid")
    ?? extractAttrByRegex(page.body, "data-usersessionid");
  const antiforgery = $page('input[name="__RequestVerificationToken"]').first().attr("value")
    ?? extractAttrByRegex(
      page.body,
      'name="__RequestVerificationToken" type="hidden" value',
      /value="([^"]+)"/,
    );
  if (!userSessionId) throw new Error("userSessionId not found in ticket step HTML");
  if (!antiforgery) throw new Error("antiforgery token not found");
  session.userSessionId = userSessionId;
  session.antiforgery = antiforgery;

  // Pick cheapest ticket type (lowest unit-price attr)
  let bestTc: string | null = null;
  let bestPrice = Infinity;
  $page(".ticket-flow-2-option-card[data-tc]").each((_, el) => {
    const $el = $page(el);
    const tc = $el.attr("data-tc");
    const price = parseInt($el.attr("data-unit-price") ?? "0", 10);
    if (tc && price > 0 && price < bestPrice) {
      bestPrice = price;
      bestTc = tc;
    }
  });
  if (!bestTc) {
    // fallback: first data-tc anywhere
    bestTc = $page("[data-tc]").first().attr("data-tc") ?? null;
  }
  if (!bestTc) throw new Error("no TicketTypeCode found on ticket step");

  const addRes = await cineverseRequest(session, "/Ticketing/AddTicketWithConcession", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Requested-With": "XMLHttpRequest",
    },
    referer: `https://www.paribucineverse.com${ticketPath}`,
    body: JSON.stringify({
      CinemaId: cinemaCode,
      SessionId: sessionId,
      UserSessionId: userSessionId,
      TicketTypes: [{ TicketTypeCode: bestTc, Qty: 1 }],
      Concessions: [],
      Barcodes: [],
      BarcodesWithAreas: [],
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
  if (addJson.Result !== 0) {
    throw new Error(`AddTicket Result=${addJson.Result}: ${addJson.ErrorDescription ?? ""}`);
  }

  const bookingBody = new URLSearchParams();
  bookingBody.append("CinemaCode", cinemaCode);
  bookingBody.append("SessionId", sessionId);
  bookingBody.append("UserSessionId", userSessionId);
  const seatRes = await cineverseRequest(session, "/Ticketing/BookingSeat", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
      "X-Requested-With": "XMLHttpRequest",
    },
    referer: `https://www.paribucineverse.com/biletleme/~step~seat~code~${cinemaCode}~session~${sessionId}~user~${userSessionId}`,
    body: bookingBody,
  });
  if (seatRes.status !== 200) {
    throw new Error(`BookingSeat failed: HTTP ${seatRes.status}`);
  }
  if (seatRes.body.trim().length < 50) {
    throw new Error("BookingSeat returned empty body");
  }
  return parseSeatMap(seatRes.body);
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
  const rawRows: SeatRow[] = [];
  $("table#seatContainer tbody tr, #seatContainer tbody tr, #seatContainer tr").each((_, tr) => {
    const $tr = $(tr);
    const letter = $tr.find(".seat-letter").first().text().trim();
    if (!letter) return;
    const seats: Seat[] = [];
    $tr.find("td").each((_, td) => {
      const $td = $(td);
      const classes = ($td.attr("class") ?? "").split(/\s+/).filter(Boolean);
      if (classes.includes("no-seat")) return;
      const $seat = $td.find(".seat").first();
      if ($seat.length === 0) return;
      const number = parseInt($seat.attr("data-number") ?? $seat.text().trim(), 10);
      const col = parseInt($seat.attr("data-c") ?? "0", 10);
      const r = parseInt($seat.attr("data-r") ?? "0", 10);
      const areaCategoryCode = $seat.attr("data-cc") ?? "";
      const area = parseInt($seat.attr("data-a") ?? "0", 10);
      const occupied = classes.includes("occupied");
      const handicapped = classes.includes("handicapped");
      const loveseat = classes.includes("loveseat");
      seats.push({
        row: letter,
        rowIndex: r,
        col,
        number,
        areaCategoryCode,
        area,
        occupied,
        handicapped,
        loveseat,
      });
    });
    if (seats.length > 0) {
      rawRows.push({ letter, rowIndex: 0, seats });
    }
  });
  // The seat table lists the row farthest from the screen first; reverse so index 0 = row next to the screen.
  rawRows.reverse();
  const rows = rawRows.map((r, i) => ({
    ...r,
    rowIndex: i,
    seats: r.seats.map((s) => ({ ...s, rowIndex: i })),
  }));
  const totalSeats = rows.reduce((n, r) => n + r.seats.length, 0);
  const occupiedSeats = rows.reduce(
    (n, r) => n + r.seats.filter((s) => s.occupied).length,
    0,
  );
  return {
    rows,
    totalRows: rows.length,
    totalSeats,
    occupiedSeats,
    availableSeats: totalSeats - occupiedSeats,
  };
}
