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

import {catalogLinks,detailPoster} from "../src/lib/cineverse/posters";
test("match official detail links by title and reject mismatched details",()=>{
 const p="https://cdn-web.marsgate.tr/300/Files/POSTER/Test.jpg";
 const index=catalogLinks('<a href="/aksiyon-filmleri/test-filmi-izle">Test Film</a>');
 assert.equal(index.get("test film")?.[0]?.path,"/aksiyon-filmleri/test-filmi-izle");
 assert.equal(detailPoster('<meta property="og:image" content="'+p+'"><h2>Test Film</h2>',"Test Film"),p);
 assert.equal(detailPoster('<meta property="og:image" content="'+p+'"><h2>Other Film</h2>',"Test Film"),undefined);
});

import {filmDetailPath,filmSlugPath} from "../src/lib/cineverse/client";
test("real Hunger Games canonical link is accepted instead of discarded",()=>{
 const path="/filmler/aclik-oyunlari-hasatta-gundogumu";
 assert.equal(filmDetailPath("https://www.paribucineverse.com"+path),path);
 assert.equal(filmSlugPath("aclik-oyunlari-hasatta-gundogumu"),path);
 assert.equal(filmDetailPath("https://www.paribucineverse.com/filmler"),undefined);
 assert.equal(filmDetailPath("https://example.com"+path),undefined);
 const index=catalogLinks('<a href="'+path+'">Açlık Oyunları: Hasatta Gündoğumu</a>');
 assert.equal(index.get("aclik oyunlari hasatta gundogumu")?.[0]?.path,path);
});

import {posterImageUrl} from "../src/lib/cineverse/posterUrl";
test("actual Hunger Games CDN movie_posters URL works in booking, catalog and detail parsers",()=>{
 const url="https://cdn-web.marsgate.tr/255//files/movie_posters/HO00008471_639300701440609677_aclik-oyunlari-hasatta-gundogumu.png";
 const title="Açlık Oyunları: Hasatta Gündoğumu";
 const path="/filmler/aclik-oyunlari-hasatta-gundogumu";
 assert.equal(posterImageUrl(url),url);
 assert.equal(parseFilms('<div id="film-test"><h2>'+title+'</h2><img data-src="'+url+'"></div>')[0]?.posterUrl,url);
 assert.equal(catalogLinks('<a href="'+path+'"><img src="'+url+'" alt="'+title+'"></a>').get("aclik oyunlari hasatta gundogumu")?.[0]?.poster,url);
 assert.equal(detailPoster('<meta property="og:image" content="'+url+'"><h1>'+title+'</h1>',title),url);
 assert.equal(posterImageUrl("https://example.com/files/movie_posters/test.png"),undefined);
 assert.equal(posterImageUrl("https://cdn-web.marsgate.tr/files/movie_posters/placeholder.png"),undefined);
});
