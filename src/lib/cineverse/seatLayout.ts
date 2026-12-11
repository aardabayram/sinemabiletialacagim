import type {Seat} from "./types";

export interface SeatBlock { column: number; seats: Seat[]; }

/** The displayed grid reserves column 1 for the row letter. A real loveseat
 * is rendered as a single spanning block, retaining each numbered seat.
 * Never merge unrelated or non-contiguous seats. */
export function seatBlocks(seats: Seat[], min: number, max: number, rotate: boolean): SeatBlock[] {
  const columnOf = (seat: Seat) => rotate ? max-seat.col+2 : seat.col-min+2;
  const sorted = [...seats].sort((a,b)=>columnOf(a)-columnOf(b));
  const blocks: SeatBlock[] = [];
  for (const seat of sorted) {
    const column = columnOf(seat);
    const last = blocks[blocks.length-1];
    if (last && seat.loveseat && seat.pairId && last.seats.every(s=>s.loveseat && s.pairId === seat.pairId) && column === last.column+last.seats.length) {
      last.seats.push(seat);
    } else {
      blocks.push({column,seats:[seat]});
    }
  }
  return blocks;
}
