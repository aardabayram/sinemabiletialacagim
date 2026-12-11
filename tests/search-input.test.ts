import {test} from "node:test";
import assert from "node:assert/strict";
import {SearchInput,WebSearchInput,toSearchQuery} from "../src/lib/cineverse/searchInput";
test("web and MCP share exact movie and nine-zone filters",()=>{
 const raw={city:"Ankara",movieId:"film-1",partySize:2,seatZones:["middle-center","back-left"],hallTypes:["imax"],cinemaIds:["a"],dates:["2026-12-20"]};
 assert.deepEqual(toSearchQuery(SearchInput.parse(raw)),toSearchQuery(WebSearchInput.parse(raw)));
 assert.equal(SearchInput.safeParse({city:"Ankara",partySize:2}).success,false);
 assert.equal(SearchInput.safeParse({...raw,seatZones:["front-up"]}).success,false);
 assert.equal(SearchInput.safeParse({...raw,timeRangeStart:"27:99"}).success,false);
});
test("legacy film name search remains compatible",()=>{
 assert.equal(toSearchQuery(SearchInput.parse({city:"Ankara",movie:"Avengers",partySize:2})).movieQuery,"Avengers");
});
