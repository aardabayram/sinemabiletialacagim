import { NextRequest, NextResponse } from "next/server";
import { search } from "@/lib/cineverse/search";
import {WebSearchInput,toSearchQuery} from "@/lib/cineverse/searchInput";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(req: NextRequest) {
  try {
    const json = await req.json();
    const query=toSearchQuery(WebSearchInput.parse(json));
    if (req.headers.get("accept") !== "application/x-ndjson") return NextResponse.json(await search(query, {signal:req.signal}));
    const encoder = new TextEncoder();
    const stop = new AbortController();
    req.signal.addEventListener("abort", () => stop.abort(), {once:true});
    if (req.signal.aborted) stop.abort();
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const send = (event: unknown) => { if (!stop.signal.aborted) controller.enqueue(encoder.encode(JSON.stringify(event)+"\n")); };
        try {
          await search(query, {signal:stop.signal,onUpdate:result => send({result})});
        } catch (e) {
          send({error:e instanceof Error ? e.message : String(e)});
        } finally {
          if (!stop.signal.aborted) controller.close();
        }
      },
      cancel() { stop.abort(); }
    });
    return new Response(stream,{headers:{"Content-Type":"application/x-ndjson; charset=utf-8","Cache-Control":"no-store","X-Accel-Buffering":"no"}});
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
