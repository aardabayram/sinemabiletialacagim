import { fetchCinemas, fetchFilms, fetchSessionDates, fetchShowtimes, fetchSeatMap } from "./client";
import { newSession } from "./http";
import { findAdjacentGroups, filterGroups, rankGroups } from "./seatFinder";
import type { Cinema, FormatCombo, SearchQuery, SearchResult, SearchResultSession, Showtime } from "./types";

const BASE_URL = "https://www.paribucineverse.com";

export async function search(query: SearchQuery): Promise<SearchResult> {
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
  const cityLower = query.city.trim().toLowerCase();
  let cinemas = allCinemas.filter((c) =>
    c.city.toLowerCase() === cityLower
    || c.city.toLowerCase().includes(cityLower)
    || cityLower.includes(c.city.toLowerCase()),
  );
  if (cinemas.length === 0) {
    throw new Error(
      `"${matchedFilm.title}" ${query.city} için gösterimde değil. Gösterildiği şehirler: ${
        [...new Set(allCinemas.map((c) => c.city))].sort().join(", ")
      }`,
    );
  }
  if (query.maxCinemas) cinemas = cinemas.slice(0, query.maxCinemas);

  // 3. For each cinema → dates in query → showtimes in time range → seat map
  const resultSessions: SearchResultSession[] = [];
  const [tStart, tEnd] = [parseTimeToMinutes(query.timeRangeStart), parseTimeToMinutes(query.timeRangeEnd)];
  const maxSessionsPerCinema = query.maxSessionsPerCinema ?? 6;

  for (const cinema of cinemas) {
    let dates: string[] = [];
    try {
      const avail = await fetchSessionDates(matchedFilm.id, cinema.id, session);
      const availSet = new Set(avail.map((d) => d.date));
      dates = query.dates.filter((d) => availSet.has(d));
      if (dates.length === 0 && query.dates.length === 0) {
        // No specific dates → take all available
        dates = avail.map((d) => d.date);
      }
    } catch (e) {
      errors.push({ where: `dates@${cinema.title}`, message: String(e) });
      continue;
    }

    const showtimes: Showtime[] = [];
    for (const date of dates) {
      try {
        const st = await fetchShowtimes(matchedFilm.id, cinema.id, date, session);
        showtimes.push(...st);
      } catch (e) {
        errors.push({ where: `sessions@${cinema.title}/${date}`, message: String(e) });
      }
    }
    const formats = query.formats ?? [];
    const filtered = showtimes
      .filter((s) => s.available)
      .filter((s) => formats.length === 0
        || (s.dimension !== null && s.language !== null
          && formats.includes(`${s.dimension}-${s.language}` as FormatCombo)))
      .filter((s) => {
        const minutes = parseShowtimeKeyMinutes(s.showtimeKey);
        return minutes >= tStart && minutes <= tEnd;
      })
      .slice(0, maxSessionsPerCinema);

    for (const st of filtered) {
      try {
        const seatMap = await fetchSeatMap(st.cinemaCode, st.sessionId, newSession());
        const groups = findAdjacentGroups(seatMap, query.partySize);
        const preferred = filterGroups(groups, query.rowPreferences, query.seatSides ?? []);
        const ranked = rankGroups(preferred, seatMap, query.rowPreferences);
        resultSessions.push({
          cinema,
          showtime: st,
          seatMap,
          suggestedGroups: ranked.slice(0, 5),
          bookingUrl: BASE_URL + st.bookingHref,
        });
      } catch (e) {
        errors.push({
          where: `seats@${cinema.title}/${st.showtimeKey}`,
          message: String(e),
        });
      }
    }
  }

  return {
    movieId: matchedFilm.id,
    movieTitle: matchedFilm.title || matchedFilm.id,
    partySize: query.partySize,
    sessions: resultSessions,
    errors,
  };
}

function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map((x) => parseInt(x, 10));
  return (h ?? 0) * 60 + (m ?? 0);
}

function parseShowtimeKeyMinutes(key: string): number {
  // showtimeKey = YYYYMMDDHHMMSS → extract HH, MM
  if (key.length < 12) return 0;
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
