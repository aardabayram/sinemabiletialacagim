import { fetchCinemas, fetchFilms, fetchSessionDates, fetchShowtimes, fetchSeatMap, SeatQueryError } from "./client";
import { newSession, CineverseAccessError } from "./http";
import { normalizeText, shiftDate, timeMatches, trSort, cityKey, isKnownCity, listCities } from "./filters";
import { findAdjacentGroups, filterGroups, rankGroups } from "./seatFinder";
import { matchesHall } from "./hallTypes";
import type { Cinema, FormatCombo, SearchQuery, SearchResult, SearchResultSession, Showtime } from "./types";

const BASE_URL = "https://www.paribucineverse.com";

export async function search(query: SearchQuery, options: { onUpdate?: (result: SearchResult) => void; signal?: AbortSignal } = {}): Promise<SearchResult> {
  const errors: SearchResult["errors"] = [];
  const session = newSession();

  // 1. Resolve film from the chain-wide on-sale list
  const films = await fetchFilms(null, session);
  const movieQueryNorm = normalize(query.movieQuery);
  const matchedFilm = query.movieId
    ? films.find((f) => f.id === query.movieId)
    : films.find((f) => normalize(f.title).includes(movieQueryNorm))
      ?? films.find((f) => tokenMatch(f.title, query.movieQuery.trim().toLowerCase()));
  if (!matchedFilm) {
    throw new Error(
      `Film bulunamadı: "${query.movieQuery}". Vizyondakiler: ${
        films.slice(0, 20).map((f) => f.title || f.id).join(" | ")
      }`,
    );
  }

  // 2. Only cinemas that actually screen this film, narrowed to the city
  const allCinemas = await fetchCinemas(session, [matchedFilm.id]);
  const cityLower = cityKey(query.city);
  const exact = allCinemas.filter(c => cityLower==="istanbul" ? cityKey(c.city).startsWith("istanbul") : cityKey(c.city) === cityLower);
  let cinemas = exact.length || isKnownCity(query.city) || !cityLower ? exact : allCinemas.filter(c => cityKey(c.city).includes(cityLower));
  if (cinemas.length === 0) {
    throw new Error(
      `"${matchedFilm.title}" ${query.city} için gösterimde değil. Gösterildiği şehirler: ${
        listCities(allCinemas).join(", ")
      }`,
    );
  }
  if (query.cinemaIds?.length) cinemas = cinemas.filter(c => query.cinemaIds!.includes(c.id));
  cinemas.sort((a,b) => trSort(a.title,b.title));

  // 3. For each cinema → dates in query → showtimes in time range → seat map
  const resultSessions: SearchResultSession[] = [];
  const [tStart, tEnd] = [parseTimeToMinutes(query.timeRangeStart), parseTimeToMinutes(query.timeRangeEnd)];
  const candidates: Array<{ cinema: Cinema; st: Showtime }> = [];
  const requestedDays = new Set(query.dates.map(d => shiftDate(d,0).replace(/-/g,"")));

  for (const cinema of cinemas) {
    if (options.signal?.aborted) break;
    let dates: string[] = [];
    try {
      const avail = await fetchSessionDates(matchedFilm.id, cinema.id, session);
      const availSet = new Set(avail.map((d) => d.date));
      const wanted = new Set(query.dates.flatMap(d => [d, shiftDate(d,-1)]));
      dates = [...wanted].filter(d => availSet.has(d)).sort();
      if (dates.length === 0 && query.dates.length === 0) {
        // No specific dates → take all available
        dates = avail.map((d) => d.date);
      }
    } catch (e) {
      if (e instanceof CineverseAccessError) throw e;
      errors.push({ where: `dates@${cinema.title}`, message: String(e) });
      continue;
    }

    const showtimes: Showtime[] = [];
    for (const date of dates) {
      if (options.signal?.aborted) break;
      try {
        const st = await fetchShowtimes(matchedFilm.id, cinema.id, date, session);
        showtimes.push(...st);
      } catch (e) {
        if (e instanceof CineverseAccessError) throw e;
        errors.push({ where: `sessions@${cinema.title}/${date}`, message: String(e) });
      }
    }
    const formats = query.formats ?? [];
    const filtered = [...new Map(showtimes.map(s => [s.cinemaCode + ':' + s.sessionId,s])).values()]
      .filter((s) => s.available)
      .filter((s) => matchesHall(s.hallTech,s.formatLabel,query.hallTypes ?? []))
      .filter((s) => formats.length === 0
        || (s.dimension !== null && s.language !== null
          && formats.includes(`${s.dimension}-${s.language}` as FormatCombo)))
      .filter((s) => {
        const minutes = parseShowtimeKeyMinutes(s.showtimeKey);
        return (requestedDays.size === 0 || requestedDays.has(s.dateStr)) && timeMatches(minutes,tStart,tEnd);
      })
      .sort((a,b) => a.showtimeKey.localeCompare(b.showtimeKey));
    candidates.push(...filtered.map(st => ({ cinema, st })));
  }
  candidates.sort((a,b) => a.st.showtimeKey.localeCompare(b.st.showtimeKey) || trSort(a.cinema.title,b.cinema.title));
  const matches = candidates.map(({cinema,st}) => ({cinema,showtime:st,bookingUrl:BASE_URL+st.bookingHref}));
  const state: SearchResult = {
    movieId: matchedFilm.id, movieTitle: matchedFilm.title || matchedFilm.id, partySize:query.partySize,
    sessions: resultSessions, errors, matches, matchedSessions: matches.length, attemptedSessions:0, seatIssues:[]
  };
  const publish = () => options.onUpdate?.(state);
  publish();
  for (const {cinema,st} of candidates) {
      if (options.signal?.aborted) { state.scanStopped = "Tarama kullanıcı tarafından durduruldu."; break; }
      state.attemptedSessions = (state.attemptedSessions ?? 0)+1;
      try {
        const seatMap = await fetchSeatMap(st.cinemaCode, st.sessionId, newSession(), query.partySize, query.ticketPreference ?? "any");
        seatMap.orientation = query.orientation ?? "bottom";
        const groups = findAdjacentGroups(seatMap, query.partySize, query.orientation);
        const preferred = filterGroups(groups, query.rowPreferences, query.seatSides ?? []).filter(g=>!query.seatZones?.length || query.seatZones.includes(`${g.region}-${g.side}`));
        const ranked = rankGroups(preferred, seatMap, query.rowPreferences, query.orientation);
        resultSessions.push({
          cinema,
          showtime: st,
          seatMap,
          suggestedGroups: ranked.slice(0, 5),
          bookingUrl: BASE_URL + st.bookingHref,
        });
      } catch (e) {
        if (e instanceof SeatQueryError) {
          state.seatIssues!.push({sessionKey:st.cinemaCode+":"+st.sessionId,kind:e.kind,message:e.message});
        } else {
          errors.push({ where: `seats@${cinema.title}/${st.showtimeKey}`, message: e instanceof Error ? e.message : String(e) });
        }
        if (e instanceof CineverseAccessError) { state.scanStopped = e.message + " Tarama durduruldu."; break; }
      } finally {
        publish();
      }
  }

  publish();
  return state;
}

function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map((x) => parseInt(x, 10));
  return (h ?? 0) * 60 + (m ?? 0);
}

function parseShowtimeKeyMinutes(key: string): number {
  // showtimeKey = YYYYMMDDHHMMSS → extract HH, MM
  if (key.length < 12) return NaN;
  const hh = parseInt(key.slice(8, 10), 10);
  const mm = parseInt(key.slice(10, 12), 10);
  return hh * 60 + mm;
}

function tokenMatch(title: string, query: string): boolean {
  const tTokens = new Set(title.toLowerCase().split(/\s+/));
  const qTokens = query.split(/\s+/);
  return qTokens.every((q) => tTokens.has(q));
}

function normalize(s: string): string {
  return s
    .toLocaleLowerCase("tr-TR")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/ı/g, "i")
    .replace(/ş/g, "s")
    .replace(/ğ/g, "g")
    .replace(/ç/g, "c")
    .replace(/ö/g, "o")
    .replace(/ü/g, "u")
    .replace(/\s+/g, " ")
    .trim();
}
