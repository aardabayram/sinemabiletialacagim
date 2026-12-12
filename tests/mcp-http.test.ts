import {test} from "node:test";
import assert from "node:assert/strict";
import {POST} from "../src/app/mcp/route";

const rpc=(body:unknown)=>POST(new Request("http://localhost/mcp",{
  method:"POST",
  headers:{"Content-Type":"application/json",Accept:"application/json, text/event-stream"},
  body:JSON.stringify(body),
}));

test("remote MCP endpoint answers initialize and lists the same tools as stdio",async()=>{
  const init=await rpc({jsonrpc:"2.0",id:1,method:"initialize",params:{protocolVersion:"2025-06-18",capabilities:{},clientInfo:{name:"test",version:"1"}}});
  assert.equal(init.status,200);
  assert.equal((await init.json()).result.serverInfo.name,"paribu-cineverse-seats");

  const list=await rpc({jsonrpc:"2.0",id:2,method:"tools/list",params:{}});
  assert.equal(list.status,200);
  const names=(await list.json()).result.tools.map((t:{name:string})=>t.name).sort();
  assert.deepEqual(names,["find_adjacent_seats","get_film_availability","list_cities","list_films","list_showtimes"]);
});
