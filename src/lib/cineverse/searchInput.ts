import {z} from "zod";
import {HALL_OPTIONS,type HallType} from "./hallTypes";
import type {SearchQuery} from "./types";
import {shiftDate} from "./filters";
export const SEAT_ZONES=["front-left","front-center","front-right","middle-left","middle-center","middle-right","back-left","back-center","back-right"] as const;
export const FORMATS=["2D-altyazili","2D-dublaj","3D-altyazili","3D-dublaj"] as const;
export const DateInput=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v=>{try{return shiftDate(v,0)===v;}catch{return false;}});
export const TimeInput=z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
export const SearchFields=z.object({
  city:z.string().trim().min(1),
  movie:z.string().trim().min(1).optional(),
  movieId:z.string().regex(/^[a-z0-9-]{1,80}$/i).optional(),
  dates:z.array(DateInput).default([]),
  timeRangeStart:TimeInput.default("00:00"),
  timeRangeEnd:TimeInput.default("23:59"),
  partySize:z.number().int().min(1).max(12),
  rowPreferences:z.array(z.enum(["front","middle","back"])).default([]),
  seatSides:z.array(z.enum(["left","center","right"])).default([]),
  seatZones:z.array(z.enum(SEAT_ZONES)).default([]),
  formats:z.array(z.enum(FORMATS)).default([]),
  hallTypes:z.array(z.custom<HallType>(v=>HALL_OPTIONS.some(o=>o.value===v))).default([]),
  cinemaIds:z.array(z.string()).default([]),
  ticketPreference:z.enum(["full","student","cinema-day","any"]).default("full"),
  orientation:z.enum(["bottom","top"]).default("bottom"),
});
export const SearchInput=SearchFields.refine(q=>!!q.movie||!!q.movieId,{message:"Film adı veya film kimliği gerekli."});
export const WebSearchInput=SearchFields.extend({dates:z.array(DateInput).max(7).default([])}).refine(q=>!!q.movie||!!q.movieId,{message:"Film adı veya film kimliği gerekli."});
export function toSearchQuery(q:z.infer<typeof SearchFields>):SearchQuery{
  const {movie,...rest}=q;
  return {...rest,movieQuery:movie??q.movieId??""};
}
