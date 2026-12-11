import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { search } from "@/lib/cineverse/search";
import { HALL_OPTIONS } from "@/lib/cineverse/hallTypes";
import type { HallType } from "@/lib/cineverse/hallTypes";

export const runtime = "nodejs";
export const maxDuration = 120;

const Body = z.object({
  city: z.string().min(1),
  movie: z.string().min(1),
  movieId: z.string().uuid().optional(),
  dates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(7).default([]),
  timeRangeStart: z.string().regex(/^\d{2}:\d{2}$/).default("00:00"),
  timeRangeEnd: z.string().regex(/^\d{2}:\d{2}$/).default("23:59"),
  partySize: z.number().int().min(1).max(12),
  rowPreferences: z.array(z.enum(["front", "middle", "back"])).default([]),
  seatSides: z.array(z.enum(["left", "center", "right"])).default([]),
  seatZones: z.array(z.enum(["front-left","front-center","front-right","middle-left","middle-center","middle-right","back-left","back-center","back-right"])).default([]),
  formats: z.array(z.enum(["2D-altyazili", "2D-dublaj", "3D-altyazili", "3D-dublaj"])).default([]),
  hallTypes: z.array(z.custom<HallType>(v=>HALL_OPTIONS.some(o=>o.value===v))).default([]),
  cinemaIds: z.array(z.string()).default([]),
  ticketPreference: z.enum(["full","student","cinema-day","any"]).default("full"),
  orientation: z.enum(["bottom","top"]).default("bottom"),
});

export async function POST(req: NextRequest) {
  try {
    const json = await req.json();
    const q = Body.parse(json);
    const query = {
      city: q.city,
      movieQuery: q.movie,
      movieId: q.movieId,
      dates: q.dates,
      timeRangeStart: q.timeRangeStart,
      timeRangeEnd: q.timeRangeEnd,
      partySize: q.partySize,
      rowPreferences: q.rowPreferences,
      seatSides: q.seatSides,
      seatZones: q.seatZones,
      formats: q.formats,
      hallTypes: q.hallTypes,
      cinemaIds: q.cinemaIds,
      ticketPreference: q.ticketPreference,
      orientation: q.orientation,
    };
    if (req.headers.get("accept") !== "application/x-ndjson") return NextResponse.json(await search(query, {signal:req.signal}));
    const encoder = new TextEncoder();
    const stop = new AbortController();
    req.signal.addEventListener("abort", () => stop.abort(), {once:true});
    if (req.signal.aborted) stop.abort();
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const send = (event: unknown) => { if (!stop.signal.aborted) controller.enqueue(encoder.encode(JSON.stringify(event)+"\n")); };
        try {
          await search(query, {signal:stop.signal,onUpdate:result => send({result})});
        } catch (e) {
          send({error:e instanceof Error ? e.message : String(e)});
        } finally {
          if (!stop.signal.aborted) controller.close();
        }
      },
      cancel() { stop.abort(); }
    });
    return new Response(stream,{headers:{"Content-Type":"application/x-ndjson; charset=utf-8","Cache-Control":"no-store","X-Accel-Buffering":"no"}});
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
