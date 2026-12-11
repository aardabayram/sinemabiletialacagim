import {test} from "node:test";
import assert from "node:assert/strict";
import {canonicalCity,listCities,cityKey,isKnownCity,cinemaCity} from "../src/lib/cineverse/filters";
import {parseFilms} from "../src/lib/cineverse/client";
test("normalize only cities present in source",()=>{
  assert.deepEqual(listCities([{city:" İSTANBUL (Avrupa) "},{city:"Istanbul Anadolu"},{city:"ANKARA"},{city:" Ankara "},{city:""},{city:"İZMİR"}]),["Ankara","İstanbul Anadolu","İstanbul Avrupa","İzmir"]);
  assert.equal(canonicalCity("İzmit"),"Kocaeli");
});
test("poster is recovered from duplicate card, lazy source and background",()=>{
 const id="bd994021-eb4c-4db2-ae10-7cc7f14d5689";
 const html=`<div id="film-${id}"><h2>Test</h2><img src="/Assets/icon.svg"></div><div class="movie-item-card" data-id="${id}"><div class="poster" style="background-image:url('https://cdn-web.marsgate.tr/300/Files/POSTER/Test.jpg')"></div></div><div id="film-second"><h2>Second</h2><img data-lazy-src="https://cdn-web.marsgate.tr/Files/POSTER/Second.jpg"></div>`;
 const films=parseFilms(html);
 assert.equal(films.length,2);
 assert.equal(films[0]?.posterUrl,"https://cdn-web.marsgate.tr/300/Files/POSTER/Test.jpg");
 assert.equal(films[1]?.posterUrl,"https://cdn-web.marsgate.tr/Files/POSTER/Second.jpg");
});

test("district labels merge into provinces while Istanbul sides remain distinct",()=>{
  assert.deepEqual(listCities([{city:"İzmir Karşıyaka"},{city:"İZMİR"},{city:"Izmir - Bornova"},{city:"İstanbul (Avrupa Yakası)"},{city:"İstanbul Anadolu"},{city:"Istanbul Asya"}]),["İstanbul Anadolu","İstanbul Avrupa","İzmir"]);
  assert.equal(cityKey("İzmir Karşıyaka"),cityKey("İzmir"));
  assert.notEqual(cityKey("İstanbul Avrupa"),cityKey("İstanbul Anadolu"));
  assert.equal(canonicalCity("İstanbul"),"İstanbul");
  assert.equal(isKnownCity("İstanbul Avrupa"),true);
});

test("exact screenshot aliases and official side labels",()=>{
  assert.equal(canonicalCity("KARŞIYAKA / IZMIR"),"İzmir");
  assert.equal(canonicalCity("Manavgat/Antalya"),"Antalya");
  assert.equal(canonicalCity("Afyonkarahisar"),"Afyon");
  assert.deepEqual(listCities([{city:"KARŞIYAKA / IZMIR"},{city:"İzmir"},{city:"Manavgat/Antalya"},{city:"Antalya"},{city:"İstanbul"},{city:"İstanbul Avrupa"},{city:"İstanbul Anadolu"}]),["Antalya","İstanbul Anadolu","İstanbul Avrupa","İzmir"]);
  assert.equal(cinemaCity("İstanbul","Kadıköy / İstanbul"),"İstanbul Anadolu");
  assert.equal(cinemaCity("İstanbul","Bakırköy / İstanbul"),"İstanbul Avrupa");
  assert.equal(cinemaCity("İstanbul","",undefined,"İstanbul Avrupa"),"İstanbul Avrupa");
  assert.equal(cinemaCity("İstanbul","Belirsiz adres"),"İstanbul");
});
