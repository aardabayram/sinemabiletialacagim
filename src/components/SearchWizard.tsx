"use client";
import {useState,useRef,useEffect} from "react";
import type {Cinema,Film,FormatCombo,RowRegion,SeatSide,TicketPreference,SearchResult} from "@/lib/cineverse/types";
import {dateRange,shiftDate,todayInTurkey,normalizeText,trSort,cityKey,timeMatches} from "@/lib/cineverse/filters";
import {HALL_OPTIONS,type HallType} from "@/lib/cineverse/hallTypes";
import ResultList from "./ResultList";
import AgentOnboard from "./AgentOnboard";
import type {CityAvailability,FilmAvailability,ScheduleAvailability} from "@/lib/cineverse/browseTypes";
import styles from "./SearchWizard.module.css";

type Zone=`${RowRegion}-${SeatSide}`;
const steps=["Şehir","Film","Tarih & saat","Kişi sayısı","Koltuk bölgesi","Salon & format"];
const titles=["Sinemaya nerede gidelim?","Bu gece hangi hikâyeye?","Ne zaman müsaitsin?","Kaç kişilik yer ayıralım?","En sevdiğin yer neresi?","Nasıl bir sinema deneyimi?"];
const subtitles=["Şehrini seç, diğer detayları birlikte planlayalım.","Vizyondaki veya ön satıştaki bir filmi seç.","Bir gün ya da en fazla yedi günlük bir aralık belirle.","Yan yana oturacak kişi sayısını ve bilet tipini seç.","Perdeye göre dokuz bölgeden istediğin yerleri işaretle.","Salon teknolojisini, dil ve formatı, istersen sinemaları seç."];
const rows:RowRegion[]=["front","middle","back"];
const sides:SeatSide[]=["left","center","right"];
const rowNames={front:"Ön",middle:"Orta",back:"Arka"};
const sideNames={left:"Sol",center:"Orta",right:"Sağ"};
const formats:Array<{value:FormatCombo,label:string}>=[{value:"2D-altyazili",label:"2D Altyazılı"},{value:"2D-dublaj",label:"2D Dublaj"},{value:"3D-altyazili",label:"3D Altyazılı"},{value:"3D-dublaj",label:"3D Dublaj"}];
const tickets:Array<{value:TicketPreference,label:string}>=[{value:"full",label:"Tam"},{value:"student",label:"Öğrenci"},{value:"cinema-day",label:"Sinema Günü"},{value:"any",label:"En ucuz genel bilet"}];
const toggle=<T,>(list:T[],value:T)=>list.includes(value)?list.filter(x=>x!==value):[...list,value];
const pretty=(s:string)=>!s?"Seçilmedi":new Date(s+"T12:00:00Z").toLocaleDateString("tr-TR",{day:"numeric",month:"short",weekday:"short",timeZone:"UTC"});

function useBrowse<T>(url:string|null){
  const [attempt,retry]=useState(0);
  const [state,setState]=useState<{url:string;attempt:number;data?:T;error?:string}|null>(null);
  useEffect(()=>{
    if(!url)return;
    const controller=new AbortController();
    void (async()=>{try{
      const res=await fetch(url,{signal:controller.signal,cache:"no-store"});
      const data=await res.json();
      if(!res.ok)throw Error(data.error||"Veri alınamadı.");
      if(!controller.signal.aborted)setState({url,attempt,data:data as T});
    }catch(e){if(!controller.signal.aborted)setState({url,attempt,error:e instanceof Error?e.message:String(e)});}})();
    return ()=>controller.abort();
  },[url,attempt]);
  const current=state&&state.url===url&&state.attempt===attempt?state:null;
  return {data:current?.data,error:current?.error,loading:!!url&&!current,retry:()=>retry(v=>v+1)};
}
function browseUrl(stage:string,city:string,params:Record<string,string>={}){
  return "/api/browse?"+new URLSearchParams({stage,city,...params});
}
function BrowseStatus({loading,error,retry}:{loading:boolean;error?:string;retry:()=>void}){
  return loading?<div className={styles.browseStatus} role="status"><span className={styles.smallSpinner}/> Güncel seçenekler Cineverse'ten alınıyor…</div>:error?<div className={styles.browseStatus} role="alert"><span>{error}</span><button className={styles.choice} onClick={retry}>Tekrar dene</button></div>:null;
}
function Poster({film,fallback,onMissing}:{film:Film;fallback?:string;onMissing:(id:string)=>void}){
  const [failed,setFailed]=useState<string[]>([]);
  const url=[film.posterUrl,fallback].find((u):u is string=>!!u&&!failed.includes(u));
  return <div className={styles.poster}>{url?<img key={url} src={url} alt={film.title+" afişi"} loading="lazy" onError={()=>{setFailed(v=>[...v,url]);onMissing(film.id);}}/>:<div className={styles.posterFallback}><span>✦</span><strong>{film.title}</strong></div>}</div>;
}

export default function SearchWizard({cities,films,cinemas}:{cities:string[],films:Film[],cinemas:Cinema[]}){
  const today=todayInTurkey();
  const [step,setStep]=useState(0);
  const [posterFallbacks,setPosterFallbacks]=useState<Record<string,string>>({});
  const posterRequested=useRef(new Set<string>());
  const posterQueue=useRef(new Set<string>());
  const posterTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  function requestPoster(id:string){
    if(posterRequested.current.has(id))return;
    posterRequested.current.add(id);posterQueue.current.add(id);
    if(posterTimer.current)return;
    posterTimer.current=setTimeout(()=>{posterTimer.current=null;const ids=[...posterQueue.current];posterQueue.current.clear();
      void (async()=>{for(let i=0;i<ids.length;i+=40){try{const res=await fetch("/api/posters",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({ids:ids.slice(i,i+40)})});if(res.ok){const data=await res.json() as {posters?:Record<string,string>};setPosterFallbacks(prev=>({...prev,...data.posters}));}}catch{}}})();
    },100);
  }
  const [city,setCity]=useState("");
  const [cityQuery,setCityQuery]=useState("");
  const [filmQuery,setFilmQuery]=useState("");
  const [movieId,setMovieId]=useState("");
  const [first,setFirst]=useState(""),[last,setLast]=useState("");
  const [month,setMonth]=useState(today.slice(0,7));
  const [pickingEnd,setPickingEnd]=useState(false);
  const [start,setStart]=useState("00:00"),[end,setEnd]=useState("23:59");
  const [party,setParty]=useState(2);
  const [ticket,setTicket]=useState<TicketPreference>("full");
  const [zones,setZones]=useState<Zone[]>([]);
  const [hallTypes,setHallTypes]=useState<HallType[]>([]);
  const [formatTypes,setFormatTypes]=useState<FormatCombo[]>([]);
  const [cinemaIds,setCinemaIds]=useState<string[]>([]);
  const [loading,setLoading]=useState(false),[done,setDone]=useState(false);
  const [result,setResult]=useState<SearchResult|null>(null),[error,setError]=useState("");
  const active=useRef<AbortController|null>(null);
  const heading=useRef<HTMLHeadingElement>(null);
  const resultsAnchor=useRef<HTMLElement>(null);
  const editorAnchor=useRef<HTMLDivElement>(null);
  const scrollTo=(el:HTMLElement|null)=>{if(!el)return;el.focus({preventScroll:true});el.scrollIntoView({block:"start",behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});};
  useEffect(()=>{if(done&&!loading)scrollTo(resultsAnchor.current);},[done,loading]);
  useEffect(()=>{try{const saved=localStorage.getItem("cine-seans-city");const match=cities.find(c=>cityKey(c)===cityKey(saved));if(saved&&match)setCity(match);else if(saved)localStorage.removeItem("cine-seans-city");}catch{}},[cities]);
  useEffect(()=>{heading.current?.focus({preventScroll:true});},[step]);
  const cityList=cities.filter(c=>normalizeText(c).includes(normalizeText(cityQuery))).sort(trSort);
  const cityData=useBrowse<CityAvailability>(city?browseUrl("city",city):null);
  const localFilms=(cityData.data?.films??[]).map(f=>({...films.find(g=>g.id===f.id),...f,posterUrl:f.posterUrl??films.find(g=>g.id===f.id)?.posterUrl}));
  const film=localFilms.find(f=>f.id===movieId);
  const filmList=localFilms.filter(f=>normalizeText(f.title).includes(normalizeText(filmQuery))).sort((a,b)=>Number(b.presale)-Number(a.presale)||trSort(a.title,b.title));
  useEffect(()=>{if(step===1)for(const f of localFilms)if(!f.posterUrl)requestPoster(f.id);},[step,cityData.data]);
  const filmData=useBrowse<FilmAvailability>(city&&movieId?browseUrl("film",city,{film:movieId}):null);
  const published=filmData.data?.publishedDays??[];
  const earliest=published[0] ? (published[0]<today?today:published[0]) : "";
  const latest=published.length?shiftDate(published[published.length-1]!,1):"";
  useEffect(()=>{if(earliest){setMonth(earliest.slice(0,7));}},[movieId,earliest]);
  const calendarData=useBrowse<ScheduleAvailability>(city&&movieId&&step>=2&&published.length&&month>=earliest.slice(0,7)&&month<=latest.slice(0,7)?browseUrl("calendar",city,{film:movieId,month}):null);
  const availableDays=[...new Set((calendarData.data?.sessions??[]).map(s=>s.date))].sort();
  const daySet=new Set(availableDays);
  useEffect(()=>{if(!first&&availableDays.length){const d=availableDays.find(day=>day.startsWith(month))??availableDays[0]!;setFirst(d);setLast(d);setMonth(d.slice(0,7));}},[calendarData.data,first,month]);
  const rangeData=useBrowse<ScheduleAvailability>(city&&movieId&&step>=5&&first&&last?browseUrl("range",city,{film:movieId,first,last}):null);
  const minutes=(v:string)=>{const [h,m]=v.split(":").map(Number);return (h??0)*60+(m??0);};
  const timeSessions=(rangeData.data?.sessions??[]).filter(s=>timeMatches(minutes(s.time),minutes(start),minutes(end)));
  const availableHalls=new Set(timeSessions.flatMap(s=>s.hallTypes));
  const availableFormats=new Set(timeSessions.map(s=>s.format));
  const eligible=timeSessions.filter(s=>(!hallTypes.length||s.hallTypes.some(h=>hallTypes.includes(h)))&&(!formatTypes.length||s.format!==null&&formatTypes.includes(s.format)));
  const cityCinemas=(filmData.data?.cinemas??[]).filter(c=>eligible.some(s=>s.cinemaId===c.id));
  const effectiveCinemas=cinemaIds.filter(id=>cityCinemas.some(c=>c.id===id));
  const effectiveMatches=eligible.filter(s=>!cinemaIds.length||effectiveCinemas.includes(s.cinemaId));
  useEffect(()=>{if(rangeData.data){setHallTypes(v=>v.filter(h=>availableHalls.has(h)));setFormatTypes(v=>v.filter(f=>availableFormats.has(f)));}},[rangeData.data,start,end]);
  useEffect(()=>{if(rangeData.data)setCinemaIds(v=>v.filter(id=>cityCinemas.some(c=>c.id===id)));},[rangeData.data,hallTypes,formatTypes,start,end]);
  const firstOfMonth=month+"-01";
  const dateObj=new Date(firstOfMonth+"T12:00:00Z");
  const offset=(dateObj.getUTCDay()+6)%7;
  const daysInMonth=new Date(Date.UTC(dateObj.getUTCFullYear(),dateObj.getUTCMonth()+1,0)).getUTCDate();
  const moveMonth=(delta:number)=>{const d=new Date(firstOfMonth+"T12:00:00Z");d.setUTCMonth(d.getUTCMonth()+delta);setMonth(d.toISOString().slice(0,7));};
  function pickDate(day:string){
    if(!daySet.has(day))return;
    if(!pickingEnd||!first||day<first||day>shiftDate(first,6)){setFirst(day);setLast(day);setPickingEnd(true);}
    else {setLast(day);setPickingEnd(false);}
  }
  function resetFilmPreferences(){setFirst("");setLast("");setMonth(today.slice(0,7));setPickingEnd(false);setCinemaIds([]);setHallTypes([]);setFormatTypes([]);}
  function selectCity(c:string){if(c!==city){setMovieId("");setFilmQuery("");resetFilmPreferences();}setCity(c);try{localStorage.setItem("cine-seans-city",c);}catch{}}
  function selectMovie(f:Film){if(f.id!==movieId)resetFilmPreferences();setMovieId(f.id);}
  function dateShortcut(a:number,b:number){const from=shiftDate(today,a),to=shiftDate(today,b);return availableDays.filter(d=>d>=from&&d<=to);}
  const canContinue=step===0?!!city:step===1?!!film&&!cityData.loading:step===2?!!filmData.data&&!!calendarData.data&&!!first&&!!last&&!!start&&!!end&&!filmData.loading&&!calendarData.loading&&!calendarData.error:step===5?!!film&&!!rangeData.data&&effectiveMatches.length>0&&!rangeData.loading:true;
  async function submit(){
    if(active.current||!film||!city||!canContinue)return;
    const controller=new AbortController();active.current=controller;
    setLoading(true);setDone(false);setResult(null);setError("");
    try{
      const res=await fetch("/api/search",{method:"POST",headers:{"Content-Type":"application/json",Accept:"application/x-ndjson"},signal:controller.signal,body:JSON.stringify({city,movie:film.title,movieId:film.id,dates:dateRange(first,last),timeRangeStart:start,timeRangeEnd:end,partySize:party,ticketPreference:ticket,orientation:"bottom",seatZones:zones,formats:formatTypes,hallTypes,cinemaIds:effectiveCinemas})});
      if(!res.ok){const data=await res.json();throw Error(data.error||"Arama başarısız");}
      if(!res.body)throw Error("Sonuç akışı alınamadı.");
      const reader=res.body.getReader(),decoder=new TextDecoder();let buffer="";
      const receive=(line:string)=>{if(!line.trim())return;const event=JSON.parse(line) as {result?:SearchResult,error?:string};if(event.error)throw Error(event.error);if(event.result)setResult(event.result);};
      while(true){const {done,value}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true});const lines=buffer.split("\n");buffer=lines.pop()??"";lines.forEach(receive);}
      receive(buffer+decoder.decode());setDone(true);
    }catch(e){setError(controller.signal.aborted?"Arama durduruldu. Alınan sonuçlar korunuyor.":e instanceof Error?e.message:String(e));setDone(true);}
    finally{active.current=null;setLoading(false);}
  }
  const total=result?.matchedSessions??0,completed=result?.attemptedSessions??0,percent=total?Math.min(100,Math.round(completed/total*100)):0;
  const summary=[city||"Şehir seçilmedi",film?.title||"Film seçilmedi",first===last?pretty(first):pretty(first)+" – "+pretty(last),party+" kişi",zones.length?zones.length+" bölge":"Her bölge",hallTypes.length?hallTypes.length+" salon türü":"Tüm salonlar"];
  return <main className={styles.page}>
    <header className={styles.nav}><div><h1 className={styles.brand}>Sinema Bileti Alacağım</h1><p className={styles.intro}>Paribu Cineverse'te şehir, film, gün ve saat aralığına göre <strong>yan yana boş koltukları</strong> tek seferde bulur.</p></div><AgentOnboard/></header>
    {done&&!loading?<section ref={resultsAnchor} tabIndex={-1} className={styles.results} aria-label="Arama sonuçları">
      <div className={styles.resultToolbar}>
        <div className={styles.resultOverview}><strong>{film?.title??result?.movieTitle??"Arama sonuçları"}</strong><div className={styles.resultMeta}><span>{city}</span><span>{first===last?pretty(first):pretty(first)+" – "+pretty(last)}</span><span>{start}–{end}</span><span>{party} kişi</span></div></div>
        <button className={styles.edit} onClick={()=>{setDone(false);setError("");setResult(null);requestAnimationFrame(()=>scrollTo(editorAnchor.current));}}>Tercihleri düzenle</button>
      </div>
      {error&&<p role="alert" className={styles.resultNotice}>{error}</p>}
      {result?<ResultList result={result}/>:!error&&<p className={styles.sub}>Arama sonucu alınamadı.</p>}
    </section>:<div ref={editorAnchor} tabIndex={-1} className={styles.layout}>
      <div className={styles.panel}>
        {!loading&&<><div className={styles.stepBar}>{steps.map((name,i)=><button key={name} type="button" disabled={loading||i>step} onClick={()=>{setStep(i);setDone(false);setError("");}} className={i===step?styles.current:i<step?styles.complete:""} aria-current={i===step?"step":undefined}><span>{i<step?"✓":String(i+1).padStart(2,"0")}</span><small>{name}</small></button>)}</div>
        <div className={styles.stepProgress}><div style={{width:((step+1)/steps.length*100)+"%"}}/></div></>}
        {!loading?<section key={step} className={styles.content}>
          <div className={styles.kicker}>ADIM {String(step+1).padStart(2,"0")} / 06</div>
          <h2 tabIndex={-1} ref={heading}>{titles[step]}</h2><p className={styles.sub}>{subtitles[step]}</p>
          {step===0&&<><input className={styles.input} type="search" placeholder="Şehir ara…" value={cityQuery} onChange={e=>setCityQuery(e.target.value)} aria-label="Şehir ara"/><div className={styles.cityGrid}>{cityList.map(c=><button key={c} aria-pressed={city===c} className={city===c?styles.selected:styles.choice} onClick={()=>selectCity(c)}><span>⌖</span>{c}{city===c&&<b>✓</b>}</button>)}</div>{!cityList.length&&<p className={styles.sub}>Şehir bulunamadı.</p>}</>}
          {step===1&&<><BrowseStatus {...cityData}/><input className={styles.input} type="search" placeholder="Film ara…" aria-label="Film ara" value={filmQuery} onChange={e=>setFilmQuery(e.target.value)}/><div className={styles.films}>{filmList.map(f=><button key={f.id} className={styles.film+(movieId===f.id?" "+styles.filmSelected:"")} aria-pressed={movieId===f.id} onClick={()=>selectMovie(f)}><Poster film={f} fallback={posterFallbacks[f.id]} onMissing={requestPoster}/><span className={styles.filmBadge}>{f.presale?"ÖN SATIŞ":"VİZYONDA"}</span>{movieId===f.id&&<span className={styles.check}>✓</span>}<strong>{f.title}</strong></button>)}</div>{cityData.data&&<p className={styles.sub}>{filmList.length} film · {city}</p>}{cityData.data&&!filmList.length&&<p className={styles.sub}>Bu şehirde eşleşen film bulunamadı.</p>}</>}
          {step===2&&<><BrowseStatus {...filmData}/><BrowseStatus {...calendarData}/>{filmData.data&&!published.length&&<p className={styles.sub}>Bu film için henüz satışa açılmış gün yok.</p>}{calendarData.data&&!availableDays.length&&<p className={styles.sub}>Bu ay satışa açık seans bulunamadı.</p>}<div className={styles.dateSummary}><div><small>İLK GÜN</small><strong>{pretty(first)}</strong></div><span>→</span><div><small>SON GÜN</small><strong>{pretty(last)}</strong></div></div><div className={styles.calendar}><header><button aria-label="Önceki ay" disabled={!earliest||month<=earliest.slice(0,7)} onClick={()=>moveMonth(-1)}>‹</button><strong>{dateObj.toLocaleDateString("tr-TR",{month:"long",year:"numeric",timeZone:"UTC"})}</strong><button aria-label="Sonraki ay" disabled={!latest||month>=latest.slice(0,7)} onClick={()=>moveMonth(1)}>›</button></header><div className={styles.calendarGrid}>{["Pt","Sa","Ça","Pe","Cu","Ct","Pa"].map(d=><small key={d}>{d}</small>)}{Array.from({length:offset},(_,i)=><span key={"blank"+i}/>)}{Array.from({length:daysInMonth},(_,i)=>{const day=month+"-"+String(i+1).padStart(2,"0");return <button key={day} disabled={day<today||!daySet.has(day)} aria-label={pretty(day)+(daySet.has(day)?film?.presale?" · Ön satış · Seans var":" · Seans var":" · Seans yok veya henüz doğrulanmadı")} aria-pressed={daySet.has(day)&&day>=first&&day<=last} className={(day===first||day===last?styles.dateEdge:day>first&&day<last?styles.dateInside:"")+(daySet.has(day)&&film?.presale?" "+styles.presaleDay:"")} onClick={()=>pickDate(day)}>{i+1}</button>;})}</div></div>{film?.presale&&<p className={styles.presaleLegend}>● Ön satışa açık seans günü</p>}<p className={styles.sub}>{pickingEnd?"Son günü seç veya tek günle devam et.":"İlk ve son gün seçilebilir."}</p><div className={styles.chips}>{[["Bugün",0,0],["Yarın",1,1],["Önümüzdeki 7 gün",0,6]].map(([label,a,b])=><button key={label} className={styles.choice} disabled={!dateShortcut(Number(a),Number(b)).length} onClick={()=>{const days=dateShortcut(Number(a),Number(b));if(!days.length)return;setFirst(days[0]!);setLast(days[days.length-1]!);setMonth(days[0]!.slice(0,7));setPickingEnd(false);}}>{label}</button>)}</div><div className={styles.times}><label>En erken<input className={styles.input} type="time" value={start} onChange={e=>setStart(e.target.value)}/></label><label>En geç<input className={styles.input} type="time" value={end} onChange={e=>setEnd(e.target.value)}/></label></div><div className={styles.chips}>{[["Tüm gün","00:00","23:59"],["Gündüz","10:00","17:00"],["Akşam","17:00","23:59"],["Gece","21:00","02:00"]].map(([label,a,b])=><button key={label} className={start===a&&end===b?styles.selected:styles.choice} onClick={()=>{setStart(a!);setEnd(b!);}}>{label}</button>)}</div></>}
          {step===3&&<><div className={styles.counter}><button aria-label="Kişi azalt" disabled={party<=1} onClick={()=>setParty(p=>p-1)}>−</button><div><strong>{party}</strong><small>KİŞİ</small></div><button aria-label="Kişi artır" disabled={party>=12} onClick={()=>setParty(p=>p+1)}>+</button></div><div className={styles.people} aria-hidden="true">{Array.from({length:party},(_,i)=><span key={i}>♟</span>)}</div><h3>Bilet türü</h3><div className={styles.chips}>{tickets.map(t=><button key={t.value} className={ticket===t.value?styles.selected:styles.choice} aria-pressed={ticket===t.value} onClick={()=>setTicket(t.value)}>{t.label}</button>)}</div></>}
          {step===4&&<><div className={styles.auditorium}><div className={styles.screen}>P E R D E</div><div className={styles.zoneGrid}>{rows.flatMap(r=>sides.map(s=>{const zone:Zone=`${r}-${s}`;return <button key={zone} className={zones.includes(zone)?styles.zoneActive:styles.zone} aria-pressed={zones.includes(zone)} onClick={()=>setZones(z=>toggle(z,zone))}><span className={styles.miniSeats} aria-hidden="true">{Array.from({length:9},(_,i)=><i key={i}/>)}</span><small>{rowNames[r]} · {sideNames[s]}</small></button>;}))}</div></div><button className={!zones.length?styles.selected:styles.choice} onClick={()=>setZones([])} aria-pressed={!zones.length}>✦ Fark etmez / en iyi koltuğu bul</button></>}
          {step===5&&<><BrowseStatus {...rangeData}/>{rangeData.data&&<p className={styles.sub}>{timeSessions.length} satışa açık seans · seçilen gün ve saat aralığı</p>}{rangeData.data&&!timeSessions.length&&<p className={styles.sub}>Bu saat aralığında seans bulunamadı. Tarih ve saat adımına dönerek değiştirebilirsin.</p>}{rangeData.data&&timeSessions.length>0&&<><h3>Salon türü</h3><div className={styles.chips}><button className={!hallTypes.length?styles.selected:styles.choice} onClick={()=>setHallTypes([])}>Tümü</button>{HALL_OPTIONS.filter(h=>availableHalls.has(h.value)).map(h=><button key={h.value} aria-pressed={hallTypes.includes(h.value)} className={hallTypes.includes(h.value)?styles.selected:styles.choice} onClick={()=>setHallTypes(v=>toggle(v,h.value))}>{h.label}</button>)}</div><h3>Format ve dil</h3><div className={styles.chips}><button className={!formatTypes.length?styles.selected:styles.choice} onClick={()=>setFormatTypes([])}>Tümü</button>{formats.filter(f=>availableFormats.has(f.value)).map(f=><button key={f.value} aria-pressed={formatTypes.includes(f.value)} className={formatTypes.includes(f.value)?styles.selected:styles.choice} onClick={()=>setFormatTypes(v=>toggle(v,f.value))}>{f.label}</button>)}</div><h3>Sinema <small>· isteğe bağlı</small></h3><div className={styles.chips}><button className={!cinemaIds.length?styles.selected:styles.choice} onClick={()=>setCinemaIds([])}>Tüm sinemalar</button>{cityCinemas.map(c=><button key={c.id} aria-pressed={cinemaIds.includes(c.id)} className={cinemaIds.includes(c.id)?styles.selected:styles.choice} onClick={()=>setCinemaIds(v=>toggle(v,c.id))}>{c.title}</button>)}</div>{!effectiveMatches.length&&<p className={styles.sub}>Bu filtrelerin birleşiminde uygun seans yok. Salon veya format seçimini değiştir.</p>}</>}</>}
          <footer className={styles.actions}><button className={styles.back} disabled={step===0} onClick={()=>setStep(s=>s-1)}>← Geri</button><button className={styles.next} disabled={!canContinue} onClick={()=>step===5?void submit():setStep(s=>s+1)}>{step===5?"Seansları bul":"Devam et"} <span>→</span></button></footer>
        </section>:loading?<section className={styles.content} role="status"><div className={styles.loader}/><h2>{result?"Koltukları analiz ediyoruz":"Seansları buluyoruz"}</h2><p className={styles.sub}>Sana uygun yerleri, bilet fiyatlarını ve salonları kontrol ediyoruz.</p><div className={styles.loadTrack}><div className={total?"":styles.indeterminate} style={total?{width:percent+"%"}:undefined}/></div><p>{result?`${completed} / ${total} seans · ${result.sessions.length} harita alındı`:"Seans listesi hazırlanıyor…"}</p><button className={styles.back} onClick={()=>active.current?.abort()}>Durdur</button></section> : null}
      </div>
      <aside className={styles.summary}><div className={styles.kicker}>SİNEMA PLANIN</div>{film&&<div className={styles.summaryPoster}><Poster key={film.id} film={film} fallback={posterFallbacks[film.id]} onMissing={requestPoster}/></div>}<div className={styles.summaryList}>{steps.map((s,i)=><div key={s}><small>{s}</small><strong>{summary[i]}</strong></div>)}</div><div className={styles.summaryFoot}>Biletini resmî siteden alırsın. Koltuk seçimi ve ödeme yapılmaz.</div></aside>
    </div>}
    <footer className={styles.footer}>Bağımsız arama aracı · Veri kaynağı: Paribu Cineverse</footer>
  </main>;
}
