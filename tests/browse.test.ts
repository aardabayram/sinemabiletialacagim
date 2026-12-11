import {test} from "node:test";
import assert from "node:assert/strict";
import {browseCity,browseFilm,browseSchedule} from "../src/lib/cineverse/browse";
import {shiftDate,todayInTurkey} from "../src/lib/cineverse/filters";
test("city union, film-specific cinemas, actual dates and hall types without booking calls",async()=>{
  const original=globalThis.fetch;
  const day=shiftDate(todayInTurkey(),2),night=shiftDate(day,1),stamp=night.replace(/-/g,"");
  const cinema=(id:string,city:string)=>({Id:id,Title:id,Slug:id,City:city,Address:"",CinemaBranchNo:id,VistaCinemaId:id,Latitude:"",Longitude:"",Technologies:[]});
  const a=cinema("a","Ankara"),b=cinema("b","Ankara"),c=cinema("c","İzmir");
  const film=(id:string)=>'<div id="film-'+id+'"><h2>'+id+'</h2></div>';
  globalThis.fetch=async(input,init)=>{
    const path=new URL(String(input)).pathname,body=String(init?.body??"");
    if(path==="/Cinema/GetCinemaListsByFilter")return Response.json({Cinemas:JSON.parse(body).ScheduledFilmIds.length?[a,c]:[a,b,c]});
    const p=new URLSearchParams(body),id=p.get("CinemaIds[]");
    if(path==="/Film/GetAllowedSalesFilmsByFilterView"){assert.notEqual(id,"c");return new Response(id==="a"?film("one"):film("two"));}
    if(path==="/Film/GetFilmSessionDatesView")return new Response('<div class="calendar-card" data-current-firstdate="'+day+'"></div>');
    if(path==="/Film/GetFilmSessionsView")return new Response('<div class="ticket-flow-card-movie-item" data-technologies="IMAX"><div class="ticket-flow-movie-subtitle">2D - ALTY</div><a class="ticket-flow-movie-datetime" id="showtime-'+stamp+'001000" data-session-available="true" data-href="/biletleme/~step~ticket~code~1~session~1">00:10</a></div>');
    throw Error("Unexpected request: "+path);
  };
  try{
    assert.deepEqual((await browseCity("Ankara")).films.map(f=>f.id),["one","two"]);
    assert.deepEqual((await browseFilm("Ankara","one")).cinemas.map(c=>c.id),["a"]);
    assert.deepEqual((await browseSchedule("Ankara","one",day,day)).sessions,[]);
    const sessions=(await browseSchedule("Ankara","one",night,night)).sessions;
    assert.equal(sessions.length,1);assert.deepEqual(sessions[0]?.hallTypes,["imax"]);assert.equal(sessions[0]?.date,night);
  }finally{globalThis.fetch=original;}
});
