import * as cheerio from "cheerio";
import type {Film} from "./types";
import {fetchFilms,filmDetailPath,filmSlugPath,extractPoster} from "./client";
import {normalizeText} from "./filters";

const base="https://www.paribucineverse.com";
const key=(v:string)=>normalizeText(v).replace(/[^a-z0-9]+/g," ").trim();
type CatalogEntry={path:string;poster?:string};
type Catalog=Map<string,CatalogEntry[]>;
const imageUrl=(raw?:string):string|undefined=>{
  if(!raw)return undefined;
  try{
    const u=new URL(raw,base);
    return u.protocol==="https:"&&/(?:^|\.)(?:marsgate\.tr|paribucineverse\.com)$/i.test(u.hostname)&&/\/(?:poster|posters|afis|afiş)\//i.test(decodeURIComponent(u.pathname))&&!/placeholder|no[-_]?image|default[-_]?poster/i.test(u.pathname)?u.href:undefined;
  }catch{return undefined;}
};
export function catalogLinks(html:string):Catalog{
  const $=cheerio.load(html),entries:Catalog=new Map();
  $("a[href]").each((_,el)=>{
    const a=$(el),path=filmDetailPath(a.attr("href"));
    if(!path)return;
    const title=a.find("h2,h3,h4").first().text().trim()||a.attr("title")||a.text().trim()||a.find("img[alt]").first().attr("alt")||"";
    const k=key(title);
    if(!k)return;
    const poster=extractPoster(a,$);
    const list=entries.get(k)??[];
    const prior=list.find(x=>x.path===path);
    if(prior){if(!prior.poster&&poster)prior.poster=poster;}
    else list.push({path,poster});
    entries.set(k,list);
  });
  return entries;
}
export function detailPoster(html:string,title:string):string|undefined{
  const $=cheerio.load(html);
  // Reject redirects to another film or a generic catalog page.
  const heading=$("h1,h2").toArray().find(el=>key($(el).text())===key(title));
  if(!heading)return undefined;
  const meta=imageUrl($('meta[property="og:image"]').attr("content"))??imageUrl($('meta[name="twitter:image"]').attr("content"));
  if(meta)return meta;
  // Search close to the matching film heading, not recommendation cards.
  let parent=$(heading).parent();
  for(let i=0;i<4&&parent.length&&!parent.is("body,html");i++,parent=parent.parent()){
    const copy=parent.clone();
    copy.find("footer,nav, a[href*='-filmi-izle'], [class*='other-film'],[class*='similar-film'],[class*='recommend']").remove();
    const url=extractPoster(copy,$);
    if(url)return url;
  }
  return undefined;
}
async function html(path:string):Promise<string>{
  let current=path;
  for(let i=0;i<3;i++){
    const response=await fetch(base+current,{headers:{Accept:"text/html","Accept-Language":"tr-TR,tr;q=0.9"},redirect:"manual",signal:AbortSignal.timeout(8000),next:{revalidate:300}});
    if([301,302,303,307,308].includes(response.status)){
      const nextPath=filmDetailPath(response.headers.get("location")??undefined);
      if(!nextPath||nextPath===current)throw Error("Beklenmeyen katalog yönlendirmesi");
      current=nextPath;continue;
    }
    if(!response.ok)throw Error("Film kataloğu HTTP "+response.status);
    return response.text();
  }
  throw Error("Film sayfası yönlendirme sınırı");
}
let catalogCache:{until:number;promise:Promise<Catalog>}|undefined;
function catalog():Promise<Catalog>{
  if(catalogCache&&catalogCache.until>Date.now())return catalogCache.promise;
  const promise=Promise.allSettled(["/filmler","/vizyondakiler"].map(html)).then(results=>{
    const out:Catalog=new Map();
    for(const result of results)if(result.status==="fulfilled"){
      for(const [k,entries] of catalogLinks(result.value)){
        const list=out.get(k)??[];
        for(const e of entries)if(!list.some(x=>x.path===e.path))list.push(e);
        out.set(k,list);
      }
    }
    if(!out.size)catalogCache=undefined;
    return out;
  });
  catalogCache={until:Date.now()+300000,promise};
  return promise;
}
let filmCache:{until:number;promise:Promise<Film[]>}|undefined;
function films():Promise<Film[]>{
  if(filmCache&&filmCache.until>Date.now())return filmCache.promise;
  const promise=fetchFilms(null).catch(e=>{filmCache=undefined;throw e;});
  filmCache={until:Date.now()+60000,promise};return promise;
}
const resolved=new Map<string,{until:number;url:string}>();
export async function resolvePosters(ids:string[]):Promise<Record<string,string>>{
  const wanted=new Set(ids),list=(await films()).filter(f=>wanted.has(f.id));
  const index=await catalog();
  const out:Record<string,string>=Object.create(null);
  let next=0;
  await Promise.all(Array.from({length:Math.min(3,list.length)},async()=>{
    while(next<list.length){
      const film=list[next++]!;
      const hit=resolved.get(film.id);
      if(hit&&hit.until>Date.now()){out[film.id]=hit.url;continue;}
      const entries=index.get(key(film.title))??[];
      const exact=entries.find(e=>e.path===film.detailPath)??(entries.length===1?entries[0]:undefined);
      let poster=exact?.poster;
      const titlePath=filmSlugPath(key(film.title).replace(/ /g,"-"));
      const paths=[...new Set([exact?.path,film.detailPath,titlePath,...entries.map(e=>e.path)].filter((v):v is string=>!!v))];
      // A derived slug is only a candidate. The returned page must match the film title.
      for(const path of paths){
        if(poster)break;
        try{poster=detailPoster(await html(path),film.title);}catch{}
      }
      if(poster){out[film.id]=poster;if(resolved.size>500)resolved.clear();resolved.set(film.id,{url:poster,until:Date.now()+3600000});}
    }
  }));
  return out;
}
