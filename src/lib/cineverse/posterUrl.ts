export function posterImageUrl(raw?:string,explicit=false):string|undefined {
  if(!raw)return undefined;
  try{
    const u=new URL(raw.trim().replace(/^url\(\s*["']?|["']?\s*\)$/g,""),"https://www.paribucineverse.com");
    if(u.protocol!=="https:"||!/(?:^|\.)(?:marsgate\.tr|paribucineverse\.com)$/i.test(u.hostname))return undefined;
    const path=decodeURIComponent(u.pathname);
    if(/placeholder|no[-_]?image|default[-_]?poster|\/assets\/.*(?:icon|logo)/i.test(path))return undefined;
    if(/\/(?:movie[-_]posters?|poster|posters|afis|afiş)\//i.test(path)||(explicit&&/\.(?:jpe?g|png|webp|avif)$/i.test(path)))return u.href;
  }catch{}
  return undefined;
}
