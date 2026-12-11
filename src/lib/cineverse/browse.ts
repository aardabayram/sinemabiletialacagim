import {fetchCinemas,fetchFilms,fetchSessionDates,fetchShowtimes} from "./client";
import {cityKey,shiftDate,todayInTurkey,trSort} from "./filters";
import {hallTypes} from "./hallTypes";
import type {Cinema,Film,FormatCombo} from "./types";
import type {BrowseSession,FilmAvailability} from "./browseTypes";

type Entry={expires:number;value:Promise<unknown>};
const cache=new Map<string,Entry>();
function cached<T>(key:string,ttl:number,load:()=>Promise<T>):Promise<T>{
  const hit=cache.get(key);
  if(hit&&hit.expires>Date.now())return hit.value as Promise<T>;
  if(cache.size>=500){for(const [k,v] of cache)if(v.expires<=Date.now())cache.delete(k);}
  if(cache.size>=500)cache.delete(cache.keys().next().value!);
  const value=load().catch(e=>{if(cache.get(key)?.value===value)cache.delete(key);throw e;});
  cache.set(key,{expires:Date.now()+ttl,value});return value;
}
const inCity=(c:Cinema,city:string)=>cityKey(city)==="istanbul"?cityKey(c.city).startsWith("istanbul"):cityKey(c.city)===cityKey(city);
const uniqueCinemas=(list:Cinema[])=>[...new Map(list.map(c=>[c.id,c])).values()];
const validDay=(d:string)=>{try{return shiftDate(d,0)===d;}catch{return false;}};
const daysFor=(filmId:string,cinemaId:string)=>cached("days:"+filmId+":"+cinemaId,120000,async()=>[...new Set((await fetchSessionDates(filmId,cinemaId)).map(d=>d.date).filter(validDay))].sort());
const showtimesFor=(filmId:string,cinemaId:string,day:string)=>cached("sessions:"+filmId+":"+cinemaId+":"+day,60000,()=>fetchShowtimes(filmId,cinemaId,day));
const cinemasFor=(city:string,filmId?:string)=>cached("cinemas:"+cityKey(city)+":"+(filmId??"all"),120000,async()=>uniqueCinemas((await fetchCinemas(undefined,filmId?[filmId]:[])).filter(c=>inCity(c,city))).sort((a,b)=>trSort(a.title,b.title)));

export async function browseCity(city:string):Promise<{films:Film[]}>{
  return cached("city:"+cityKey(city),120000,async()=>{
    const cinemas=await cinemasFor(city),byId=new Map<string,Film>();
    // The single-cinema endpoint is known; union its results rather than
    // assume an undocumented multi-cinema request has OR semantics.
    for(const cinema of cinemas){
      const films=await cached("films:"+cinema.id,120000,()=>fetchFilms(cinema.id));
      for(const f of films){
        const prior=byId.get(f.id);
        if(!prior)byId.set(f.id,{...f});
        else{
          prior.posterUrl??=f.posterUrl;
          prior.detailPath??=f.detailPath;
          if(!prior.title)prior.title=f.title;
          if(!prior.releaseDate)prior.releaseDate=f.releaseDate;
          prior.formats=[...new Set([...prior.formats,...f.formats])];
          prior.presale=prior.presale&&f.presale;
        }
      }
    }
    return {films:[...byId.values()].filter(f=>f.title).sort((a,b)=>Number(a.presale)-Number(b.presale)||trSort(a.title,b.title))};
  });
}
export async function browseFilm(city:string,filmId:string):Promise<FilmAvailability>{
  const cinemas=await cinemasFor(city,filmId),days=new Set<string>();
  const today=todayInTurkey();
  for(const c of cinemas)for(const d of await daysFor(filmId,c.id))if(d>=shiftDate(today,-1))days.add(d);
  return {cinemas,publishedDays:[...days].sort()};
}
export async function browseSchedule(city:string,filmId:string,first:string,last:string):Promise<{sessions:BrowseSession[]}>{
  const cinemas=await cinemasFor(city,filmId),sessions=new Map<string,BrowseSession>();
  // Business dates may include post-midnight showtimes on the following
  // calendar day. Read the previous business day and filter actual timestamps.
  const previous=shiftDate(first,-1),today=todayInTurkey();
  for(const cinema of cinemas){
    const dates=(await daysFor(filmId,cinema.id)).filter(d=>d>=previous&&d<=last);
    for(const d of dates){
      const showtimes=await showtimesFor(filmId,cinema.id,d);
      for(const st of showtimes){
        if(!st.available||!/^\d{14}$/.test(st.showtimeKey))continue;
        const date=st.showtimeKey.slice(0,4)+"-"+st.showtimeKey.slice(4,6)+"-"+st.showtimeKey.slice(6,8);
        if(!validDay(date)||date<first||date>last||date<today)continue;
        const time=st.showtimeKey.slice(8,10)+":"+st.showtimeKey.slice(10,12);
        const format:FormatCombo|null=st.dimension&&st.language?`${st.dimension}-${st.language}`:null;
        sessions.set(st.cinemaCode+":"+st.sessionId,{cinemaId:cinema.id,date,time,hallTypes:hallTypes(st.hallTech,st.formatLabel),format});
      }
    }
  }
  return {sessions:[...sessions.values()].sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time)||a.cinemaId.localeCompare(b.cinemaId))};
}
