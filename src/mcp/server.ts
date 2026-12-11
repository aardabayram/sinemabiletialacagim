#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { search } from "../lib/cineverse/search";
import { fetchCinemas } from "../lib/cineverse/client";
import { trSort, listCities, cityKey } from "../lib/cineverse/filters";
import { HALL_OPTIONS, hallLabels, type HallType } from "../lib/cineverse/hallTypes";
import type { RowRegion } from "../lib/cineverse/types";

const FindSeatsInput = z.object({
  city: z.string().min(1).describe("City name, e.g. 'İstanbul', 'Ankara'. Supports partial match."),
  movie: z.string().min(1).describe("Movie name or substring to search for."),
  dates: z
    .array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/))
    .default([])
    .describe("List of dates to search (YYYY-MM-DD). Empty = all available dates."),
  timeRangeStart: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .default("00:00")
    .describe("Earliest showtime (HH:MM, 24h)."),
  timeRangeEnd: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .default("23:59")
    .describe("Latest showtime (HH:MM, 24h)."),
  partySize: z.number().int().min(1).max(12).describe("Number of people wanting adjacent seats."),
  rowPreferences: z
    .array(z.enum(["front", "middle", "back"]))
    .default([])
    .describe("Preferred row regions. Empty = no preference. Multi-select allowed."),
  seatSides: z.array(z.enum(["left", "center", "right"])).default([]),
  formats: z.array(z.enum(["2D-altyazili", "2D-dublaj", "3D-altyazili", "3D-dublaj"])).default([]),
  hallTypes: z.array(z.custom<HallType>(v=>HALL_OPTIONS.some(o=>o.value===v))).default([]),
  cinemaIds: z.array(z.string()).default([]),
  ticketPreference: z.enum(["full","student","cinema-day","any"]).default("any"),
  orientation: z.enum(["bottom","top"]).default("bottom"),
});

const ListCitiesInput = z.object({});

const server = new Server(
  { name: "paribu-cineverse-seats", version: "0.1.0" },
  { capabilities: { tools: {} } },
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: "find_adjacent_seats",
      description:
        "Paribu Cineverse'te bir film için, verilen şehir/tarih/saat aralığında, N kişi için AYNI SIRADA bitişik boş koltukları bulur. Her uygun seans için önerilen koltuk gruplarını döndürür.",
      inputSchema: {
        type: "object",
        properties: {
          city: { type: "string", description: "Şehir adı, örn. 'İstanbul', 'Ankara'" },
          movie: { type: "string", description: "Film adı veya içinde geçen kelime" },
          dates: {
            type: "array",
            items: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
            description: "Gitmek istenen günler (YYYY-MM-DD). Boşsa tüm vizyondaki günler."
          },
          timeRangeStart: { type: "string", pattern: "^\\d{2}:\\d{2}$", description: "En erken saat HH:MM" },
          timeRangeEnd: { type: "string", pattern: "^\\d{2}:\\d{2}$", description: "En geç saat HH:MM" },
          partySize: { type: "integer", minimum: 1, maximum: 12, description: "Kaç kişi gidiyor" },
          rowPreferences: {
            type: "array",
            items: { type: "string", enum: ["front", "middle", "back"] },
            description: "Sıra bölgesi tercihi (çoklu seçim). front=ön (perdeye yakın), middle=orta, back=arka"
          },
          seatSides: {
            type: "array",
            items: { type: "string", enum: ["left", "center", "right"] },
            description: "Koltuk konumu, perdeye bakarken (çoklu seçim). left=sol, center=orta, right=sağ"
          },
          formats: {
            type: "array",
            items: { type: "string", enum: ["2D-altyazili", "2D-dublaj", "3D-altyazili", "3D-dublaj"] },
            description: "Seans formatı (çoklu seçim). Boşsa hepsi."
          },
          hallTypes: {type:"array",items:{type:"string",enum:HALL_OPTIONS.map(o=>o.value)},description:"Salon türleri; boşsa tümü. standard yalnızca normal salonları seçer."},
          cinemaIds: { type: "array", items: {type:"string"} },
          ticketPreference: {type:"string",enum:["full","student","cinema-day","any"]},
          orientation: {type:"string",enum:["bottom","top"]},
        },
        required: ["city", "movie", "partySize"]
      },
    },
    {
      name: "list_cities",
      description: "Paribu Cineverse'te salonu olan tüm şehirleri listeler.",
      inputSchema: { type: "object", properties: {} },
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (req) => {
  const name = req.params.name;
  const args = req.params.arguments ?? {};
  if (name === "find_adjacent_seats") {
    const parsed = FindSeatsInput.parse(args);
    const result = await search({
      city: parsed.city,
      movieQuery: parsed.movie,
      dates: parsed.dates,
      timeRangeStart: parsed.timeRangeStart,
      timeRangeEnd: parsed.timeRangeEnd,
      partySize: parsed.partySize,
      rowPreferences: parsed.rowPreferences as RowRegion[],
      seatSides: parsed.seatSides,
      formats: parsed.formats,
      hallTypes: parsed.hallTypes,
      cinemaIds: parsed.cinemaIds,
      ticketPreference: parsed.ticketPreference,
      orientation: parsed.orientation,
    });
    const sessionsWithSeats = result.sessions.filter((s) => s.suggestedGroups.length > 0);
    const summary = {
      movie: result.movieTitle,
      partySize: result.partySize,
      totalSessionsScanned: result.sessions.length,
      matchingSessions: result.matchedSessions,
      scanStopped: result.scanStopped,
      unscannedSessions: result.matches?.filter(m => !result.sessions.some(s => s.showtime.cinemaCode === m.showtime.cinemaCode && s.showtime.sessionId === m.showtime.sessionId)).map(m=>({cinema:m.cinema.title,date:formatDate(m.showtime.dateStr),time:m.showtime.time,bookingUrl:m.bookingUrl})),
      sessionsWithAdjacentSeats: sessionsWithSeats.length,
      results: sessionsWithSeats.map((s) => ({
        cinema: s.cinema.title,
        city: s.cinema.city,
        date: formatDate(s.showtime.dateStr),
        time: s.showtime.time,
        tech: s.showtime.hallTech,
        hallTypes: hallLabels(s.showtime.hallTech,s.showtime.formatLabel),
        format: s.showtime.formatLabel,
        suggestedGroups: s.suggestedGroups.map((g) => ({
          row: g.row,
          seats: g.seatNumbers,
          label: `Sıra ${g.row}: ${g.seatNumbers.join(", ")}`,
          region: g.region,
          side: g.side,
          score: g.score,
        })),
        available: `${s.seatMap.availableSeats}/${s.seatMap.totalSeats}`,
        ticketName: s.seatMap.ticketName,
        ticketPrices: s.seatMap.ticketPrices,
        capturedAt: s.seatMap.capturedAt,
        bookingUrl: s.bookingUrl,
      })),
      errors: result.errors.length > 0 ? result.errors : undefined,
    };
    return {
      content: [{ type: "text", text: JSON.stringify(summary, null, 2) }],
    };
  }
  if (name === "list_cities") {
    ListCitiesInput.parse(args);
    const cinemas = await fetchCinemas();
    const cities = listCities(cinemas);
    const grouped = cities.map((city) => ({
      city,
      cinemas: cinemas.filter((c) => cityKey(c.city) === cityKey(city)).map((c) => c.title).sort(trSort),
    }));
    return {
      content: [{ type: "text", text: JSON.stringify(grouped, null, 2) }],
    };
  }
  throw new Error(`Unknown tool: ${name}`);
});

function formatDate(yyyymmdd: string): string {
  if (yyyymmdd.length !== 8) return yyyymmdd;
  return `${yyyymmdd.slice(0, 4)}-${yyyymmdd.slice(4, 6)}-${yyyymmdd.slice(6, 8)}`;
}

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  process.stderr.write("[paribu-cineverse-seats MCP] ready on stdio\n");
}

main().catch((err) => {
  process.stderr.write(`[paribu-cineverse-seats MCP] fatal: ${err}\n`);
  process.exit(1);
});
