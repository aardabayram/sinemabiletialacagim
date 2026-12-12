import {NextRequest,NextResponse} from "next/server";
import {resolvePosters} from "@/lib/cineverse/posters";
export const runtime="nodejs";
export async function POST(req:NextRequest){
  try{
    const body=await req.json() as {ids?:unknown};
    if(!Array.isArray(body.ids)||body.ids.length>40||!body.ids.every(id=>typeof id==="string"&&/^[a-z0-9-]{1,80}$/i.test(id)))return NextResponse.json({error:"Geçersiz film listesi"},{status:400});
    return NextResponse.json({posters:await resolvePosters(body.ids)});
  }catch{return NextResponse.json({posters:{}},{status:502});}
}
