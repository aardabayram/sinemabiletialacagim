import {NextRequest,NextResponse} from "next/server";
import {browseCity,browseFilm,browseSchedule} from "@/lib/cineverse/browse";
import {isKnownCity,shiftDate,dateRange} from "@/lib/cineverse/filters";
export const runtime="nodejs";
export const maxDuration=120;
export const dynamic="force-dynamic";
export async function GET(req:NextRequest){
  const p=req.nextUrl.searchParams,city=p.get("city")??"",stage=p.get("stage"),film=p.get("film")??"";
  if(!city||!isKnownCity(city))return NextResponse.json({error:"Geçersiz şehir."},{status:400});
  try{
    if(stage==="city")return NextResponse.json(await browseCity(city));
    if(!/^[a-z0-9-]{1,80}$/i.test(film))return NextResponse.json({error:"Geçersiz film."},{status:400});
    if(stage==="film")return NextResponse.json(await browseFilm(city,film));
    if(stage==="calendar"){
      const month=p.get("month")??"";
      if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))return NextResponse.json({error:"Geçersiz ay."},{status:400});
      const first=shiftDate(month+"-01",0),next=new Date(first+"T00:00:00Z");next.setUTCMonth(next.getUTCMonth()+1);
      // Include six extra days so a seven-day selection can cross a month.
      const last=shiftDate(next.toISOString().slice(0,10),5);
      return NextResponse.json(await browseSchedule(city,film,first,last));
    }
    if(stage==="range"){
      const first=p.get("first")??"",last=p.get("last")??"";
      try{dateRange(first,last);}catch{return NextResponse.json({error:"Geçersiz tarih aralığı."},{status:400});}
      return NextResponse.json(await browseSchedule(city,film,first,last));
    }
    return NextResponse.json({error:"Geçersiz adım."},{status:400});
  }catch(e){return NextResponse.json({error:"Cineverse verisi alınamadı. "+(e instanceof Error?e.message:String(e))},{status:502});}
}
