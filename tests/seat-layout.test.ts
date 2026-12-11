import {test} from "node:test";
import assert from "node:assert/strict";
import {parseSeatMap} from "../src/lib/cineverse/client";
import {findAdjacentGroups,classifySide} from "../src/lib/cineverse/seatFinder";
const html = '<table id="seatContainer" data-allowed-cc="1"><tr><th>A</th><td class="cc-1"><a class="seat" data-number="1" data-a="1" data-cc="1"></a></td><td class="no-seat" colspan="2"></td><td class="cc-1 loveseat" colspan="2"><a class="seat" data-number="2" data-a="1" data-cc="1"></a><a class="seat" data-number="3" data-a="1" data-cc="1"></a></td><td class="occupied"><a class="seat" data-number="4" data-a="1" data-cc="1"></a></td></tr></table>';
test("physical gaps, both loveseat members, no half pairs",()=>{
  const map=parseSeatMap(html);
  assert.deepEqual(map.rows[0]?.seats.map(s=>s.col),[0,3,4,5]);
  assert.equal(map.totalSeats,4);
  assert.equal(map.availableSeats,3);
  assert.deepEqual(findAdjacentGroups(map,2).map(g=>g.seatNumbers),[[2,3]]);
  assert.deepEqual(findAdjacentGroups(map,1).map(g=>g.seatNumbers),[[1]]);
});
test("side depends on screen orientation",()=>{
  assert.equal(classifySide(0,0,10,"bottom"),"right");
  assert.equal(classifySide(0,0,10,"top"),"left");
});

import {seatBlocks} from "../src/lib/cineverse/seatLayout";
test("loveseat spans two columns in either orientation; aisle is preserved",()=>{
  const map=parseSeatMap(html);
  const seats=map.rows[0]!.seats;
  assert.deepEqual(seatBlocks(seats,0,5,false).map(b=>[b.column,b.seats.map(s=>s.number)]),[[2,[1]],[5,[2,3]],[7,[4]]]);
  assert.deepEqual(seatBlocks(seats,0,5,true).map(b=>[b.column,b.seats.map(s=>s.number)]),[[2,[4]],[3,[3,2]],[7,[1]]]);
});
