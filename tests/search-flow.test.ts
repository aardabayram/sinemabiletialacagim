import { test } from "node:test";
import assert from "node:assert/strict";
import { search } from "../src/lib/cineverse/search";

const date = "2026-12-20";
const cinema = {Id:"cinema-1",Title:"Test Sinema",Slug:"test",Address:"",City:"Ankara",CinemaBranchNo:"1",VistaCinemaId:"1",Latitude:"",Longitude:"",Technologies:[]};
const filmHtml = '<div id="film-test-film"><h2>Test Film</h2></div>';
const dateHtml = '<div class="calendar-card" data-current-firstdate="2026-12-20"></div>';
const sessionsHtml = '<div class="ticket-flow-card-movie-item"><div class="ticket-flow-movie-subtitle">2D - ALTY</div>' + [1,2,3].map(n => '<a class="ticket-flow-movie-datetime" id="showtime-202612201'+n+'0000" data-session-available="true" data-href="/biletleme/~step~ticket~code~1~session~'+n+'">1'+n+':00</a>').join("") + '</div>';
const ticketHtml = '<div data-usersessionid="test-session"></div><input name="__RequestVerificationToken" value="token"><div class="ticket-flow-2-option-card" data-tc="TAM" data-unit-price="40000"><span class="ticket-flow-2-option-title">TAM</span></div>';
const seatsHtml = '<table id="seatContainer"><tr><th>A</th><td class="cc-1"><a class="seat" data-number="1" data-a="1" data-cc="1"></a></td><td class="cc-1"><a class="seat" data-number="2" data-a="1" data-cc="1"></a></td></tr></table>';
const query = {city:"Ankara",movieQuery:"Test Film",dates:[date],timeRangeStart:"00:00",timeRangeEnd:"23:59",partySize:2,rowPreferences:[]};

test("all matching sessions are read once, without a second seat request after exit", async () => {
  const original = globalThis.fetch;
  let seatReads=0, exits=0;
  globalThis.fetch = async (input) => {
    const path = new URL(String(input)).pathname;
    if (path === "/Film/GetAllowedSalesFilmsByFilterView") return new Response(filmHtml);
    if (path === "/Cinema/GetCinemaListsByFilter") return Response.json({Cinemas:[cinema]});
    if (path === "/Film/GetFilmSessionDatesView") return new Response(dateHtml);
    if (path === "/Film/GetFilmSessionsView") return new Response(sessionsHtml);
    if (path.startsWith("/biletleme/")) return new Response(ticketHtml);
    if (path === "/Ticketing/AddTicketWithConcession") return Response.json({Result:0});
    if (path === "/Ticketing/BookingSeat") { seatReads++; return new Response(seatsHtml); }
    if (path === "/") { exits++; return new Response("home"); }
    throw new Error("Unexpected mock path: "+path);
  };
  try {
    const result=await search(query);
    assert.equal(result.matchedSessions,3);
    assert.equal(result.sessions.length,3);
    assert.equal(seatReads,3);
    assert.equal(exits,3);
    assert.equal(result.scanStopped,undefined);
    assert.equal(result.errors.length,0);
  } finally { globalThis.fetch=original; }
});
