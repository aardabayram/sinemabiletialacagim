import {test} from "node:test";
import assert from "node:assert/strict";
import {EMPTY_FILTERS,activeFilterCount,filterOptions,formatKey,matchesSessionFilters,matchesShowtimeFilters,pruneFilters,sessionPrice,type ResultFilters} from "../src/lib/cineverse/resultFilters";
import type {Cinema,SearchResult,SearchResultSession,SeatGroup,SessionMatch,Showtime} from "../src/lib/cineverse/types";

const cinema=(id:string,title:string):Cinema=>({id,title,slug:id,address:"",city:"Ankara",cinemaBranchNo:id,vistaCinemaId:id,latitude:"",longitude:"",technologies:[]});
const showtime=(sessionId:string,cinemaCode:string,dateStr:string,time:string,extra:Partial<Showtime>={}):Showtime=>({sessionId,cinemaCode,time,timeStr:time,dateStr,showtimeKey:dateStr+time.replace(":","")+"00",available:true,warning:"",formatLabel:"2D - ALTY",dimension:"2D",language:"altyazili",bookingHref:"",...extra});
const group=(score:number):SeatGroup=>({row:"F",seats:[],seatNumbers:[5,6],label:"F5-6",region:"middle",side:"center",score});
const session=(c:Cinema,st:Showtime,price:number|null,score:number|null):SearchResultSession=>({cinema:c,showtime:st,bookingUrl:"",seatMap:{rows:[],totalRows:0,totalSeats:100,occupiedSeats:40,availableSeats:60,ticketName:"Tam",ticketPrices:price===null?[{name:"Öğrenci",price:150,restricted:true}]:[{name:"Tam",price,restricted:false}]},suggestedGroups:score===null?[]:[group(score)]});

const armada=cinema("1","Cinemaximum Armada"),cepa=cinema("2","Cepa");
const evening=session(armada,showtime("s1","A","20261213","20:00"),250,90);
const lateNight=session(armada,showtime("s2","A","20261213","23:30",{dimension:"3D",language:"dublaj",formatLabel:"3D - TR"}),320,60);
const afterMidnight=session(cepa,showtime("s3","C","20261214","00:45",{hallTech:"IMAX"}),400,40);
const noFormat=session(cepa,showtime("s4","C","20261214","14:00",{dimension:null,language:null,formatLabel:"GOLD CLASS",hallTech:"gold-class"}),null,75);
const noGroups=session(cepa,showtime("s5","C","20261214","15:00"),200,null);
const unmapped:SessionMatch={cinema:armada,showtime:showtime("s6","A","20261214","21:30"),bookingUrl:""};
const sessions=[evening,lateNight,afterMidnight,noFormat,noGroups];
const result:SearchResult={movieId:"m",movieTitle:"Film",partySize:2,sessions,errors:[],matches:[...sessions,unmapped]};
const f=(patch:Partial<ResultFilters>):ResultFilters=>({...EMPTY_FILTERS,...patch});
const ids=(filters:ResultFilters)=>sessions.filter(s=>matchesSessionFilters(s,filters)).map(s=>s.showtime.sessionId);

test("empty filters pass everything",()=>{
  assert.deepEqual(ids(EMPTY_FILTERS),["s1","s2","s3","s4","s5"]);
  assert.equal(matchesShowtimeFilters(unmapped,EMPTY_FILTERS),true);
  assert.equal(activeFilterCount(EMPTY_FILTERS),0);
});
test("cinema and day filters",()=>{
  assert.deepEqual(ids(f({cinemaIds:["1"]})),["s1","s2"]);
  assert.deepEqual(ids(f({cinemaIds:["1","2"]})),["s1","s2","s3","s4","s5"]);
  assert.deepEqual(ids(f({days:["20261214"]})),["s3","s4","s5"]);
  assert.deepEqual(ids(f({cinemaIds:["1"],days:["20261214"]})),[]);
});
test("time bands, night crosses midnight",()=>{
  assert.deepEqual(ids(f({timeBand:"night"})),["s2","s3"]);
  assert.deepEqual(ids(f({timeBand:"evening"})),["s1","s2"]);
  assert.deepEqual(ids(f({timeBand:"day"})),["s4","s5"]);
});
test("format: unknown bucket only holds sessions without format data",()=>{
  assert.equal(formatKey(noFormat.showtime),"unknown");
  assert.equal(formatKey(lateNight.showtime),"3D-dublaj");
  assert.deepEqual(ids(f({formats:["unknown"]})),["s4"]);
  assert.deepEqual(ids(f({formats:["unknown","3D-dublaj"]})),["s2","s4"]);
});
test("hall type filter",()=>{
  assert.deepEqual(ids(f({hallTypes:["imax"]})),["s3"]);
  assert.deepEqual(ids(f({hallTypes:["standard"]})),["s1","s2","s5"]);
  assert.deepEqual(ids(f({hallTypes:["imax","goldclass"]})),["s3","s4"]);
});
test("price filter and unknown prices",()=>{
  assert.equal(sessionPrice(evening),250);
  assert.equal(sessionPrice(noFormat),null);
  assert.deepEqual(ids(f({maxPrice:300})),["s1","s4","s5"]);
  assert.deepEqual(ids(f({maxPrice:300,includeUnknownPrice:false})),["s1","s5"]);
  assert.deepEqual(ids(f({includeUnknownPrice:false})),["s1","s2","s3","s5"]);
});
test("min score ignores sessions without suggestions",()=>{
  assert.deepEqual(ids(f({minScore:70})),["s1","s4","s5"]);
});
test("showtime filters ignore price and score",()=>{
  assert.equal(matchesShowtimeFilters(unmapped,f({maxPrice:1,includeUnknownPrice:false,minScore:100})),true);
  assert.equal(matchesShowtimeFilters(unmapped,f({timeBand:"night",cinemaIds:["1"]})),true);
  assert.equal(matchesShowtimeFilters(unmapped,f({cinemaIds:["2"]})),false);
});
test("filter options are deduplicated and counted",()=>{
  const o=filterOptions(result);
  assert.equal(o.total,6);
  assert.deepEqual(o.cinemas,[{id:"2",title:"Cepa",count:3},{id:"1",title:"Cinemaximum Armada",count:3}]);
  assert.deepEqual(o.days,[{value:"20261213",count:2},{value:"20261214",count:4}]);
  assert.deepEqual(o.timeBands,[{value:"day",count:2},{value:"evening",count:3},{value:"night",count:3}]);
  assert.deepEqual(o.formats,[{value:"2D-altyazili",count:4},{value:"3D-dublaj",count:1},{value:"unknown",count:1}]);
  assert.deepEqual(o.hallTypes,[{value:"standard",count:4},{value:"imax",count:1},{value:"goldclass",count:1}]);
  assert.deepEqual(o.priceRange,{min:200,max:400});
  assert.equal(o.hasUnknownPrice,true);
  assert.equal(o.hasScores,true);
  assert.equal(filterOptions({...result,sessions:[evening],matches:[evening]}).days.length,1);
});
test("active count and pruning of stale selections",()=>{
  const chosen=f({cinemaIds:["1","2"],days:["20261214"],timeBand:"night",maxPrice:300,includeUnknownPrice:false,minScore:50});
  assert.equal(activeFilterCount(chosen),6);
  const pruned=pruneFilters(chosen,filterOptions({...result,sessions:[evening],matches:[evening]}));
  assert.deepEqual(pruned,f({cinemaIds:["1"],maxPrice:300,minScore:50}));
});
