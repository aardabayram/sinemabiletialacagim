/**
 * End-to-end smoke test for the Cineverse client, no UI needed.
 * Usage: npm run probe -- --city İstanbul --movie "2 Aile" --party 2 --from 18:00 --to 23:59
 */
import { search } from "../src/lib/cineverse/search";
import { fetchCinemas } from "../src/lib/cineverse/client";
import type { RowRegion } from "../src/lib/cineverse/types";

function arg(name: string, def?: string): string | undefined {
  const idx = process.argv.indexOf(`--${name}`);
  return idx !== -1 ? process.argv[idx + 1] : def;
}
function argAll(name: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < process.argv.length; i++) {
    if (process.argv[i] === `--${name}` && process.argv[i + 1]) out.push(process.argv[i + 1]!);
  }
  return out;
}

async function main() {
  if (process.argv.includes("--list-cities")) {
    const cinemas = await fetchCinemas();
    const cities = [...new Set(cinemas.map((c) => c.city))].sort();
    console.log("Cities:", cities.join(", "));
    console.log("Total cinemas:", cinemas.length);
    return;
  }

  const city = arg("city", "İstanbul")!;
  const movie = arg("movie", "")!;
  const partySize = parseInt(arg("party", "2")!, 10);
  const timeRangeStart = arg("from", "00:00")!;
  const timeRangeEnd = arg("to", "23:59")!;
  const dates = argAll("date");
  const rowPreferences = argAll("pref").filter((p): p is RowRegion =>
    ["front", "middle", "back"].includes(p),
  );

  if (!movie) {
    console.error("usage: probe --city ... --movie ... --party N [--from HH:MM] [--to HH:MM] [--date YYYY-MM-DD]... [--pref front|middle|back]...");
    process.exit(1);
  }

  console.log("Query:", { city, movie, partySize, timeRangeStart, timeRangeEnd, dates, rowPreferences });
  console.time("search");
  const result = await search({
    city,
    movieQuery: movie,
    dates,
    timeRangeStart,
    timeRangeEnd,
    partySize,
    rowPreferences,
    maxCinemas: parseInt(arg("maxCinemas", "3")!, 10),
    maxSessionsPerCinema: parseInt(arg("maxSessions", "3")!, 10),
  });
  console.timeEnd("search");

  console.log(`\nMovie: ${result.movieTitle} (${result.movieId})`);
  console.log(`Sessions scanned: ${result.sessions.length}`);
  for (const s of result.sessions) {
    console.log(
      `\n[${s.cinema.title} - ${s.showtime.dateStr} ${s.showtime.time}] ${s.seatMap.availableSeats}/${s.seatMap.totalSeats} boş`,
    );
    if (s.suggestedGroups.length === 0) {
      console.log("  × Yan yana grup bulunamadı");
    } else {
      for (const g of s.suggestedGroups.slice(0, 3)) {
        console.log(`  ✓ Sıra ${g.row}: ${g.seatNumbers.join(", ")} (${g.region})`);
      }
    }
    console.log(`  → ${s.bookingUrl}`);
  }
  if (result.errors.length > 0) {
    console.log("\nErrors:");
    for (const e of result.errors) console.log(` - ${e.where}: ${e.message}`);
  }
}

main().catch((e) => {
  console.error("FAIL:", e);
  process.exit(1);
});
